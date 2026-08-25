import { Controller, Post, Body, Res, Req } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';

import { DataExportService } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/data-export.service';

@Controller('data-export')
export class DataExportController {
  constructor(private readonly exportService: DataExportService) {}

  @Post('export-excel')
  async exportExcel(@Body() body: { columns: string[]; rows: any[]; filename: string; sql?: string; queryText?: string }, @Res() reply: FastifyReply, @Req() request: FastifyRequest) {
    const { columns, rows, filename, sql, queryText } = body;

    try {
      const buffer = await this.exportService.generateExcel(columns, rows, filename);

      const userId = (request as any).user?.id || 'system';
      await this.exportService.saveHistory({
        userId,
        queryText: queryText || '',
        sqlText: sql,
        columns,
        excelFileName: filename,
      });

      reply.raw.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
        'Content-Length': buffer.length,
      });
      reply.raw.write(buffer);
      reply.raw.end();
    } catch (error: any) {
      reply.status(500).send({ code: 500, message: `导出失败: ${error.message}` });
    }
  }
}
