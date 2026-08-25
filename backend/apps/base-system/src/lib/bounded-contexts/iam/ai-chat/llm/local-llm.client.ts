import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { lastValueFrom } from 'rxjs';

import { ChatOptions, ChatResponseChunk, LlmClient, ToolDefinition } from './llm-client.interface';

@Injectable()
export class LocalLlmClient implements LlmClient {
  private readonly logger = new Logger(LocalLlmClient.name);
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly modelDir: string;

  constructor(private config: ConfigService, private httpService: HttpService) {
    const port = this.config.get<number>('LOCAL_MODEL_PORT') || 8080;
    this.baseUrl = `http://localhost:${port}/v1/chat/completions`;
    this.defaultModel = this.config.get('LOCAL_MODEL_NAME') || 'qwen3.5-4b-q4_k_m';
    this.modelDir = this.config.get('LOCAL_MODEL_DIR') || '';
  }

  listModels(): { name: string; displayName: string; isDefault: boolean }[] {
    const results: { name: string; displayName: string; isDefault: boolean }[] = [];
    if (this.defaultModel) {
      results.push({
        name: `local:${this.defaultModel}`,
        displayName: this.defaultModel,
        isDefault: true,
      });
    }
    return results;
  }

  async chat(
    messages: ChatCompletionMessageParam[],
    tools?: ToolDefinition[],
    stream = true,
    model?: string,
    options?: ChatOptions,
  ): Promise<AsyncIterable<ChatResponseChunk> | ChatResponseChunk> {
    const actualModel = this.extractModelName(model);
    if (stream) {
      return this.streamChat(messages, tools, actualModel, options);
    }
    return this.nonStreamChat(messages, tools, actualModel, options);
  }

  private extractModelName(model?: string): string {
    if (!model) return this.defaultModel;
    if (model.startsWith('local:')) return model.substring(6) || this.defaultModel;
    return model;
  }

  private async streamChat(
    messages: ChatCompletionMessageParam[],
    tools?: ToolDefinition[],
    model?: string,
    options?: ChatOptions,
  ): Promise<AsyncIterable<ChatResponseChunk>> {
    this.logger.debug(`[LocalLlmClient] 请求: messages=${messages.length}条, tools=${tools?.length || 0}个, model=${model}`);

    const hasTools = tools && tools.length > 0;
    const requestBody: any = {
      model: model || this.defaultModel,
      messages,
      stream: true,
      temperature: options?.temperature ?? (hasTools ? 0 : 0.1),
    };
    if (hasTools) {
      requestBody.tools = tools;
    }
    if (options?.response_format) {
      requestBody.response_format = options.response_format;
    }

    const response = await lastValueFrom(
      this.httpService.post(
        this.baseUrl,
        requestBody,
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 300000,
          responseType: 'stream',
          validateStatus: (status) => status < 500,
        },
      ),
    );

    if (response.status !== 200) {
      let errBody = '';
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of response.data as AsyncIterable<Buffer>) {
          chunks.push(chunk);
        }
        errBody = Buffer.concat(chunks).toString('utf-8').substring(0, 1000);
      } catch {
        errBody = '(无法读取响应体)';
      }
      this.logger.error(`[LocalLlmClient] HTTP ${response.status}: ${errBody}`);
      const errMsg = errBody.includes('error') ? errBody.substring(0, 300) : `本地模型返回 ${response.status}: ${errBody.substring(0, 200)}`;
      throw new Error(errMsg);
    }

    const queue: ChatResponseChunk[] = [];
    let resolveNext: ((value: IteratorResult<ChatResponseChunk>) => void) | null = null;
    let isDone = false;
    const toolCalls: any[] = [];
    let buffer = '';
    let chunkCount = 0;
    let firstContentLogged = false;

    response.data.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf-8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const jsonStr = trimmed.slice(6);
        if (jsonStr === '[DONE]') {
          isDone = true;
          const validToolCalls = toolCalls.filter(Boolean);
          if (validToolCalls.length > 0) {
            queue.push({ toolCalls: validToolCalls });
          }
          queue.push({ isDone: true });
          if (resolveNext) {
            const nextValue = queue.shift();
            resolveNext({ value: nextValue!, done: false });
            resolveNext = null;
          }
          return;
        }

        try {
          const data = JSON.parse(jsonStr);
          const delta = data.choices?.[0]?.delta;

          if (delta?.reasoning_content) {
            queue.push({ reasoningContent: delta.reasoning_content });
          }

          if (delta?.content) {
            if (!firstContentLogged) {
              firstContentLogged = true;
              this.logger.debug(`[LocalLlmClient] 首个内容块: "${delta.content.substring(0, 80)}"`);
            }
            queue.push({ content: delta.content });
          }

          if (delta?.tool_calls) {
            for (const tc of delta.tool_calls) {
              if (tc.index === undefined) continue;
              if (!toolCalls[tc.index]) {
                toolCalls[tc.index] = {
                  id: tc.id ?? '',
                  type: 'function' as const,
                  function: { name: '', arguments: '' },
                };
              }
              let hasUpdate = false;
              if (tc.id) {
                toolCalls[tc.index].id = tc.id;
                hasUpdate = true;
              }
              if (tc.function?.name) {
                toolCalls[tc.index].function.name += tc.function.name;
                hasUpdate = true;
              }
              if (tc.function?.arguments) {
                toolCalls[tc.index].function.arguments += tc.function.arguments;
                hasUpdate = true;
              }
              if (hasUpdate) {
                queue.push({
                  toolCalls: [{ ...toolCalls[tc.index] }],
                  isPartial: true,
                });
              }
            }
          }
        } catch (e) {
          this.logger.debug(`[LocalLlmClient] 解析流数据失败: ${e.message}`);
        }
      }

      if (resolveNext && queue.length > 0) {
        const nextValue = queue.shift();
        resolveNext({ value: nextValue!, done: false });
        resolveNext = null;
      }
    });

    response.data.on('end', () => {
      isDone = true;
      const validToolCalls = toolCalls.filter(Boolean);
      this.logger.debug(`[LocalLlmClient] 流结束, toolCalls=${validToolCalls.length}`);
      if (validToolCalls.length > 0) {
        queue.push({ toolCalls: validToolCalls });
      }
      queue.push({ isDone: true });
      if (resolveNext) {
        const nextValue = queue.shift();
        resolveNext({ value: nextValue!, done: false });
        resolveNext = null;
      }
    });

    response.data.on('error', (err: Error) => {
      this.logger.error(`[LocalLlmClient] 流错误: ${err.message}`);
      isDone = true;
      queue.push({ isDone: true });
      if (resolveNext) {
        resolveNext({ value: queue.shift()!, done: false });
        resolveNext = null;
      }
    });

    return {
      [Symbol.asyncIterator]() {
        return {
          next(): Promise<IteratorResult<ChatResponseChunk>> {
            if (queue.length > 0) {
              const value = queue.shift();
              if (value?.isDone) {
                return Promise.resolve({ value: value!, done: true });
              }
              return Promise.resolve({ value: value!, done: false });
            }
            if (isDone) {
              return Promise.resolve({ value: undefined, done: true });
            }
            return new Promise((resolve) => {
              resolveNext = resolve;
            });
          },
        };
      },
    };
  }

  private async nonStreamChat(
    messages: ChatCompletionMessageParam[],
    tools?: ToolDefinition[],
    model?: string,
    options?: ChatOptions,
  ): Promise<ChatResponseChunk> {
    const hasTools = tools && tools.length > 0;
    const requestBody: any = {
      model: model || this.defaultModel,
      messages,
      stream: false,
      temperature: options?.temperature ?? (hasTools ? 0 : 0.1),
    };
    if (hasTools) {
      requestBody.tools = tools;
    }
    if (options?.response_format) {
      requestBody.response_format = options.response_format;
    }

    const response = await lastValueFrom(
      this.httpService.post(
        this.baseUrl,
        requestBody,
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 300000,
        },
      ),
    );

    const message = response.data?.choices?.[0]?.message;
    if (!message) {
      return { content: '', isDone: true };
    }

    const toolCalls = message.tool_calls?.map((tc: any) => ({
      id: tc.id,
      type: 'function' as const,
      function: {
        name: tc.function?.name || '',
        arguments: tc.function?.arguments || '',
      },
    }));

    return {
      content: message.content || '',
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      isDone: true,
    };
  }
}
