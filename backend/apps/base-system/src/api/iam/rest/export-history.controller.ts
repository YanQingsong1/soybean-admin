// export-history.controller.ts
import { Controller, Get, Delete, Param, ParseIntPipe, Req, Query } from '@nestjs/common';
import { FastifyRequest } from 'fastify';

import { DataExportService } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/data-export.service';

@Controller('export-history')
export class ExportHistoryController {
  constructor(private readonly exportService: DataExportService) {}

  @Get()
  async findAll(
    @Req() request: FastifyRequest,  // 显式声明类型
    @Query('page', ParseIntPipe) page: number = 1,
    @Query('pageSize', ParseIntPipe) pageSize: number = 10,
  ) {
    // 假设 request.user 中包含 id 属性
    const userId = (request as any).user?.id || 'system';
    return this.exportService.getHistory(userId, page, pageSize);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.exportService.deleteHistory(id);
    return { code: 0, message: 'success' };
  }
}
