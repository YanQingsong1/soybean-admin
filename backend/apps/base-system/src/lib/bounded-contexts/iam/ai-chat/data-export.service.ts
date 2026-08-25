import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

@Injectable()
export class DataExportService {
  constructor(private prisma: PrismaService) {}

  async generateExcel(columns: string[], rows: any[], filename: string): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet 1');
    sheet.columns = columns.map(c => ({ header: c, key: c }));
    rows.forEach(row => sheet.addRow(row));
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);  // 关键：转换为标准 Buffer
  }

  async saveHistory(data: {
    userId: string;
    queryText: string;
    sqlText?: string;
    columns: string[];
    excelFileName: string;
  }) {
    return this.prisma.exportHistory.create({
      data: {
        userId: data.userId,
        queryText: data.queryText,
        sqlText: data.sqlText,
        columns: data.columns,
        excelFileName: data.excelFileName,
      },
    });
  }

  async getHistory(userId: string, page: number, pageSize: number) {
    const [list, total] = await Promise.all([
      this.prisma.exportHistory.findMany({
        where: { userId },
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.exportHistory.count({ where: { userId } }),
    ]);
    return { list, total };
  }

  async deleteHistory(id: number) {
    await this.prisma.exportHistory.delete({ where: { id } });
  }
}
