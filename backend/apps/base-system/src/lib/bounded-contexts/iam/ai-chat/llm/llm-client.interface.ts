import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: ToolParameterProperty;
  };
}

export interface ToolParameterProperty {
  type: string;
  description?: string;
  enum?: (string | number)[];
  default?: any;
  items?: ToolParameterProperty;
  properties?: Record<string, ToolParameterProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatResponseChunk {
  content?: string;
  reasoningContent?: string;
  toolCalls?: ToolCall[];
  isDone?: boolean;
  isPartial?: boolean;
}

/** 额外调用选项：用于强制 JSON 输出、控制采样温度等 */
export interface ChatOptions {
  temperature?: number;
  response_format?: { type: 'json_object' | 'text' };
}

export interface LlmClient {
  chat(
    messages: ChatCompletionMessageParam[],
    tools?: ToolDefinition[],
    stream?: boolean,
    model?: string,
    options?: ChatOptions,
  ): Promise<AsyncIterable<ChatResponseChunk> | ChatResponseChunk>;
}

export type LlmClientType = 'cloud' | 'local' | 'siliconflow';

export interface ProviderModel {
  name: string;
  displayName: string;
  description?: string;
}

export interface ProviderConfig {
  type: LlmClientType;
  label: string;
  models: ProviderModel[];
}

export const LLM_CLIENT_TOKEN = 'LLM_CLIENT_TOKEN';
