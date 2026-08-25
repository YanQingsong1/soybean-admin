import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ImportSelectionTagCommand, ImportSelectionTagRow } from './import-selection-tag.command';

const BATCH_SIZE = 500;

@CommandHandler(ImportSelectionTagCommand)
export class ImportSelectionTagHandler
  implements ICommandHandler<ImportSelectionTagCommand, { success: number; skipped: number; errors: string[] }>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: ImportSelectionTagCommand): Promise<{ success: number; skipped: number; errors: string[] }> {
    const { rows, startDate } = command;
    const errors: string[] = [];
    const validRows: ImportSelectionTagRow[] = [];

    // 解析起始日期阈值
    let startThreshold: Date | null = null;
    if (startDate) {
      startThreshold = new Date(startDate);
      if (isNaN(startThreshold.getTime())) {
        return { success: 0, skipped: 0, errors: ['起始日期格式错误'] };
      }
      // 含当天，将时间置为当天 00:00:00
      startThreshold.setHours(0, 0, 0, 0);
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const line = i + 2;

      if (!row.employeeId) {
        errors.push(`第 ${line} 行：缺少工号`);
        continue;
      }

      const result = row.certificationResult?.trim();
      if (result !== '通过' && result !== '破格') {
        continue;
      }

      // 日期过滤：仅导入起始日期之后（含当天）的数据
      if (startThreshold) {
        if (!row.certificationDate) {
          errors.push(`第 ${line} 行：工号 ${row.employeeId} 缺少任职资格获得时间`);
          continue;
        }
        const rowDate = new Date(row.certificationDate);
        if (isNaN(rowDate.getTime())) {
          errors.push(`第 ${line} 行：工号 ${row.employeeId} 任职资格获得时间格式错误`);
          continue;
        }
        rowDate.setHours(0, 0, 0, 0);
        if (rowDate < startThreshold) {
          continue;
        }
      }

      if (!row.capabilityLevel?.trim()) {
        errors.push(`第 ${line} 行：工号 ${row.employeeId} 缺少能力级别`);
        continue;
      }

      validRows.push(row);
    }

    if (validRows.length === 0) {
      return { success: 0, skipped: 0, errors };
    }

    let successCount = 0;
    let skippedCount = 0;

    try {
      for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
        const batch = validRows.slice(i, i + BATCH_SIZE);
        if (batch.length === 0) continue;

        const employeeIds: string[] = [];
        const caseClauses: string[] = [];
        const parameters: any[] = [];

        batch.forEach((row) => {
          employeeIds.push(row.employeeId);
          caseClauses.push(`WHEN $${parameters.length + 1} THEN $${parameters.length + 2}`);
          parameters.push(row.employeeId, row.capabilityLevel.trim());
        });

        const idPlaceholders = employeeIds.map((_, idx) => `$${parameters.length + idx + 1}`).join(', ');
        parameters.push(...employeeIds);

        const sql = `
          UPDATE employee
          SET selection_tag = CASE employee_id
            ${caseClauses.join(' ')}
          END,
          updated_at = $${parameters.length + 1}
          WHERE employee_id IN (${idPlaceholders})
        `;
        parameters.push(new Date());

        const result: any = await this.prisma.$executeRawUnsafe(sql, ...parameters);
        successCount += result as number;
        skippedCount += batch.length - (result as number);
      }
    } catch (err: any) {
      errors.push(`数据库操作失败：${err.message}`);
      return { success: 0, skipped: 0, errors };
    }

    return { success: successCount, skipped: skippedCount, errors };
  }
}
