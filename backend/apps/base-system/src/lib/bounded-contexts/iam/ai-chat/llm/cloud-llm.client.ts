import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

import { ChatOptions, ChatResponseChunk, LlmClient, ToolDefinition } from './llm-client.interface';

interface ProviderEndpoint {
  baseURL: string;
  apiKey: string;
  defaultModel: string;
  supportsThinking: boolean;
  label: string;
  models: string[]; // 新增：支持多个模型
}

/**
 * 判断某个模型是否原生返回 reasoning_content（即使不显式传 thinking 参数）。
 * 硅基流动的 R1 系列蒸馏模型（DeepSeek-R1-*）即使不传 thinking 也会在 delta 中带 reasoning_content。
 */
function modelHasNativeReasoning(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  return /deepseek[-_]r1/i.test(lower) || lower.includes('reasoner') || lower.includes('/qwq-');
}

/**
 * 判断模型名是否属于 "不支持 function calling" 的已知模型族（例如 SiliconFlow 上的 R1 系列）。
 * 主要用于提前跳过带 tools 请求，或者在 400 后优雅回退。
 */
function modelSupportsTools(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  // R1 系列在 SiliconFlow 上常返回 "Function call is not supported for this model."
  if (/deepseek[-_]r1/i.test(lower)) return false;
  if (lower.includes('deepseek-reasoner')) return false;
  if (lower.includes('/qwq-')) return false;
  return true;
}

@Injectable()
export class CloudLlmClient implements LlmClient {
  private readonly logger = new Logger(CloudLlmClient.name);
  private providers: Map<string, ProviderEndpoint>;
  private defaultProvider: string;

  constructor(private config: ConfigService) {
    this.providers = new Map();

    // ----- 火山引擎配置（仅一个默认模型） -----
    const volcanoUrl = this.config.get('VOLCANO_API_URL');
    const volcanoKey = this.config.get('VOLCANO_API_KEY');
    const volcanoModel = this.config.get('VOLCANO_MODEL') || 'doubao-seed-2-0-pro-260215';
    if (volcanoUrl && volcanoKey) {
      this.providers.set('cloud', {
        baseURL: volcanoUrl,
        apiKey: volcanoKey,
        defaultModel: volcanoModel,
        supportsThinking: true,
        label: '火山引擎',
        models: [volcanoModel], // 仅一个模型
      });
    }

    // ----- 硅基流动配置（支持多个模型，通过环境变量 SILICONFLOW_MODELS 指定） -----
    const sfUrl = this.config.get('SILICONFLOW_API_URL') || 'https://api.siliconflow.cn/v1';
    const sfKey = this.config.get('SILICONFLOW_API_KEY');
    const sfDefaultModel = this.config.get('SILICONFLOW_MODEL') || 'Qwen/Qwen3.5-4B';

    // 读取额外的模型列表（逗号分隔）
    const sfModelsStr = this.config.get('SILICONFLOW_MODELS');
    let sfModels: string[] = [];
    if (sfModelsStr) {
      sfModels = sfModelsStr.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
    // 如果未配置额外模型，则至少包含默认模型
    if (sfModels.length === 0) {
      sfModels = [sfDefaultModel];
    } else {
      // 确保默认模型也在列表中（如果不在则添加）
      if (!sfModels.includes(sfDefaultModel)) {
        sfModels.push(sfDefaultModel);
      }
    }

    if (sfKey) {
      this.providers.set('siliconflow', {
        baseURL: sfUrl,
        apiKey: sfKey,
        defaultModel: sfDefaultModel,
        supportsThinking: false,
        label: '硅基流动',
        models: sfModels, // 所有可用的模型
      });
    }

    this.defaultProvider = this.providers.has('cloud') ? 'cloud' : 'siliconflow';
  }

  getProviderConfig(provider?: string): ProviderEndpoint | null {
    const key = provider || this.defaultProvider;
    return this.providers.get(key) || null;
  }

  listProviders(): { key: string; label: string; defaultModel: string }[] {
    const result: { key: string; label: string; defaultModel: string }[] = [];
    for (const [key, cfg] of this.providers) {
      result.push({ key, label: cfg.label, defaultModel: cfg.defaultModel });
    }
    return result;
  }

  /**
   * 返回所有已配置的模型列表，供前端下拉菜单使用
   * 每个模型的 name 为 "provider:modelName" 格式，前端选中后会在聊天请求中传递
   */
  getConfiguredModels(): { provider: string; label: string; models: { name: string; displayName: string; isDefault: boolean }[] }[] {
    const result: { provider: string; label: string; models: { name: string; displayName: string; isDefault: boolean }[] }[] = [];
    for (const [key, cfg] of this.providers) {
      const models = cfg.models.map(modelName => ({
        name: `${key}:${modelName}`,       // 例如 "siliconflow:Qwen/Qwen3.5-4B"
        displayName: modelName,
        isDefault: modelName === cfg.defaultModel,
      }));
      result.push({
        provider: key,
        label: cfg.label,
        models,
      });
    }
    return result;
  }

  async chat(
    messages: ChatCompletionMessageParam[],
    tools?: ToolDefinition[],
    stream = true,
    model?: string,
    options?: ChatOptions,
  ): Promise<AsyncIterable<ChatResponseChunk>> {
    if (!stream) {
      throw new Error('云端模型仅支持流式输出');
    }

    const providerKey = this.determineProvider(model);
    const provider = this.providers.get(providerKey);
    if (!provider) {
      throw new Error(`未找到模型提供商配置: ${providerKey}`);
    }

    const actualModel = this.extractModelName(model, provider.defaultModel);
    const supportsThinking = provider.supportsThinking || modelHasNativeReasoning(actualModel);

    const client = new OpenAI({
      baseURL: provider.baseURL,
      apiKey: provider.apiKey,
      // 单次请求整体超时（毫秒）。OpenAI SDK 默认 10 分钟过长，
      // 这里设为 120s 防止小模型生成困难时长时间挂起被网关切断
      timeout: 120_000,
      // 关闭 SDK 内置重试，由上层统一处理重试逻辑
      maxRetries: 0,
    });

    const requestBody: any = {
      model: actualModel,
      messages,
      stream: true,
    };

    // 提前过滤已知不支持 tools 的模型族，避免返回 400。
    const effectiveTools = modelSupportsTools(actualModel) ? (tools && tools.length > 0 ? tools : undefined) : undefined;
    if (effectiveTools && effectiveTools.length > 0) {
      requestBody.tools = effectiveTools;
    }

    if (provider.supportsThinking) {
      requestBody.thinking = { type: 'enabled' };
    }

    // 应用额外选项：温度、JSON 强制输出
    if (options) {
      if (typeof options.temperature === 'number') {
        requestBody.temperature = options.temperature;
      }
      if (options.response_format) {
        requestBody.response_format = options.response_format;
      }
    }

    this.logger.debug(
      `[CloudLlmClient] 请求 ${provider.label}: model=${actualModel}, messages=${messages.length}, tools=${effectiveTools?.length || 0}, supportsThinking=${supportsThinking}`,
    );

    // 第一层尝试：按计算好的 effectiveTools 发送
    let tryTools = !!effectiveTools;
    let attempt = 0;
    while (attempt < 2) {
      attempt++;
      try {
        const body = { ...requestBody };
        if (!tryTools) {
          delete body.tools;
        }
        const response: any = await client.chat.completions.create(body);
        return this.transformStream(response, supportsThinking);
      } catch (err: any) {
        let errMsg = err?.message || String(err);
        let parsedErr: any = null;
        let status: number | undefined;
        if (err?.response) {
          status = err.response.status;
          try {
            const rawBody = await err.response.text();
            try {
              parsedErr = JSON.parse(rawBody);
            } catch {
              // ignore JSON parse err
            }
            if (parsedErr?.message) {
              errMsg = `${parsedErr.message}`;
            } else if (parsedErr?.error?.message) {
              errMsg = `${parsedErr.error.message}`;
            } else {
              errMsg = `HTTP ${status}: ${rawBody.substring(0, 500)}`;
            }
          } catch {
            errMsg = `HTTP ${status}: ${err?.response?.data ? JSON.stringify(err.response.data).substring(0, 300) : errMsg}`;
          }
        }

        const isToolsUnsupported =
          status === 400 &&
          (typeof errMsg === 'string') &&
          (errMsg.includes('Function call is not supported') ||
            errMsg.includes('tools') ||
            errMsg.includes('tool_choice') ||
            errMsg.includes('function call'));

        // 如果带 tools 发送的 400 明确是 "不支持 function calling"，回退一次到不带 tools
        if (tryTools && isToolsUnsupported && attempt === 1) {
          this.logger.warn(
            `[CloudLlmClient] 模型 ${actualModel} 不支持 function calling（${errMsg}），自动回退到不带 tools 的纯对话`,
          );
          tryTools = false;
          continue;
        }

        this.logger.error(`[CloudLlmClient] ${provider.label} 请求失败: ${errMsg}`);
        throw new Error(errMsg);
      }
    }
    // 不会运行到这里，为 TS 留兜底
    throw new Error('CloudLlmClient chat: unexpected code path');
  }

  private determineProvider(model?: string): string {
    if (!model) return this.defaultProvider;
    if (model.startsWith('cloud:')) return 'cloud';
    if (model.startsWith('siliconflow:') || model === 'siliconflow') return 'siliconflow';
    if (model.startsWith('local:')) return 'local';
    return this.defaultProvider;
  }

  private extractModelName(model: string | undefined, defaultModel: string): string {
    if (!model) return defaultModel;
    const colonIdx = model.indexOf(':');
    if (colonIdx === -1) return model;
    return model.substring(colonIdx + 1) || defaultModel;
  }

  private async *transformStream(response: any, supportsThinking: boolean): AsyncIterable<ChatResponseChunk> {
    const toolCalls: any[] = [];
    let hasReasoning = false;

    for await (const part of response) {
      const delta = part.choices[0]?.delta;

      if (supportsThinking && delta?.reasoning_content) {
        if (!hasReasoning) {
          hasReasoning = true;
        }
        yield { reasoningContent: delta.reasoning_content };
      }

      if (delta?.content) {
        if (hasReasoning) {
          hasReasoning = false;
        }
        yield { content: delta.content };
      }

      if (delta?.tool_calls) {
        if (hasReasoning) {
          hasReasoning = false;
        }
        for (const tc of delta.tool_calls) {
          if (tc.index === undefined) continue;
          if (!toolCalls[tc.index]) {
            toolCalls[tc.index] = { id: tc.id ?? '', type: 'function', function: { name: '', arguments: '' } };
          }
          if (tc.id) toolCalls[tc.index].id = tc.id;
          if (tc.function?.name) toolCalls[tc.index].function.name += tc.function.name;
          if (tc.function?.arguments) toolCalls[tc.index].function.arguments += tc.function.arguments;
        }
        // 增量 yield：把当前累积的 toolCalls 快照发出，标记 isPartial
        const snapshot = toolCalls
          .filter(Boolean)
          .map((tc) => ({
            id: tc.id,
            type: tc.type,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          }));
        if (snapshot.length > 0) {
          yield { toolCalls: snapshot, isPartial: true };
        }
      }
    }

    // 流结束：发出最终完整的 toolCalls（不带 isPartial，供上层做最终解析）
    const validToolCalls = toolCalls.filter(Boolean);
    if (validToolCalls.length > 0) {
      yield { toolCalls: validToolCalls };
    }

    yield { isDone: true };
  }
}
