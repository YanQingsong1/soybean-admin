import { Injectable } from '@nestjs/common';

import { CloudLlmClient } from './cloud-llm.client';
import { LlmClient, LlmClientType } from './llm-client.interface';
import { LocalLlmClient } from './local-llm.client';

@Injectable()
export class LlmClientFactory {
  constructor(
    private readonly cloudLlmClient: CloudLlmClient,
    private readonly localLlmClient: LocalLlmClient,
  ) {}

  getClient(type: LlmClientType): LlmClient {
    if (type === 'local') return this.localLlmClient;
    return this.cloudLlmClient;
  }

  getClientForModel(model: string): { client: LlmClient; type: LlmClientType } {
    if (model.startsWith('local:')) {
      return { client: this.localLlmClient, type: 'local' };
    }
    if (model.startsWith('siliconflow:') || model === 'siliconflow') {
      return { client: this.cloudLlmClient, type: 'siliconflow' };
    }
    return { client: this.cloudLlmClient, type: 'cloud' };
  }

  listProviders() {
    const cloudProviders = this.cloudLlmClient.listProviders();
    const models = this.localLlmClient.listModels();
    return {
      providers: cloudProviders,
      localModels: models,
    };
  }

  getCloudClient(): CloudLlmClient {
    return this.cloudLlmClient;
  }
}
