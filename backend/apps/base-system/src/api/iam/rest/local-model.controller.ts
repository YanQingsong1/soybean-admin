import { Controller, Get, Post, Delete } from '@nestjs/common';

import { LocalModelProcessService } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/local-model-process.service';

import { ApiRes } from '@lib/infra/rest/res.response';

@Controller('local-model')
export class LocalModelController {
  constructor(private modelProcessService: LocalModelProcessService) {}

  @Get('status')
  async getStatus() {
    return ApiRes.success({
      running: this.modelProcessService.isRunning(),
      apiUrl: this.modelProcessService.getApiUrl(),
    });
  }

  @Post('start')
  async start() {
    const result = await this.modelProcessService.startModel();
    if (result.success) {
      return ApiRes.success({ success: true, message: result.message });
    }
    return ApiRes.error(500, result.message);
  }

  @Delete('stop')
  async stop() {
    const result = await this.modelProcessService.stopModel();
    if (result.success) {
      return ApiRes.success({ success: true, message: result.message });
    }
    return ApiRes.error(500, result.message);
  }
}