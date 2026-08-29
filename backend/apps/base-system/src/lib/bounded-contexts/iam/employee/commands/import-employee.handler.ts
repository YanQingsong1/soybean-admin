import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { getActiveProvinceOrNull } from '@lib/shared/prisma/province-scope';

import { ImportEmployeeCommand } from './import-employee.command';

const BATCH_SIZE = 500;

@CommandHandler(ImportEmployeeCommand)
export class ImportEmployeeHandler
  implements ICommandHandler<ImportEmployeeCommand, { success: number; errors: string[] }>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: ImportEmployeeCommand): Promise<{ success: number; errors: string[] }> {
    const { rows } = command;
    // 原始 SQL INSERT 绕过 Prisma 扩展，需要显式带上当前激活省区，
    // 否则会落到 schema 默认值 "henan"，导致跨省区导入数据错乱。
    const province = getActiveProvinceOrNull() ?? 'henan';
    const errors: string[] = [];
    const validRows: any[] = [];
    const seenIds = new Set<string>();

    // 1. 数据清洗与校验
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const line = i + 2;

      if (
        !row.employeeId ||
        !row.name ||
        !row.gender ||
        !row.entryDate ||
        !row.center ||
        !row.jobLevel ||
        !row.position
      ) {
        errors.push(`第 ${line} 行：缺少必填字段`);
        continue;
      }
      if (seenIds.has(row.employeeId)) {
        errors.push(`第 ${line} 行：工号 ${row.employeeId} 在文件中重复`);
        continue;
      }
      seenIds.add(row.employeeId);

      const entryDate = new Date(row.entryDate);
      if (isNaN(entryDate.getTime())) {
        errors.push(`第 ${line} 行：入职日期格式错误`);
        continue;
      }

      // 年龄：允许为空，校验为非负整数
      let age: number | null = null;
      if (row.age !== null && row.age !== undefined && !isNaN(Number(row.age))) {
        const parsed = Number(row.age);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < 200) {
          age = parsed;
        }
      }

      validRows.push({
        employeeId: row.employeeId,
        name: row.name,
        age,
        gender: row.gender,
        entryDate,
        center: row.center,
        selectionTag: row.selectionTag || null,
        jobLevel: row.jobLevel,
        position: row.position,
        educationTag: row.educationTag || null,
        major: row.major || null,
        firstLine: row.firstLine || null,
        elimination: row.elimination || null,
      });
    }

    if (validRows.length === 0) {
      return { success: 0, errors };
    }

    const excelEmployeeIds = validRows.map((r) => r.employeeId);

    try {
      // 2. 事务：删除多余记录 + 分批 upsert
      await this.prisma.$transaction(async (tx) => {
        await tx.employee.deleteMany({
          where: {
            employeeId: { notIn: excelEmployeeIds },
          },
        });

        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const batch = validRows.slice(i, i + BATCH_SIZE);
          if (batch.length === 0) continue;

          const values: string[] = [];
          const parameters: any[] = [];

          batch.forEach((row, batchIdx) => {
            const base = batchIdx * 16;
            values.push(
              `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16})`,
            );
            parameters.push(
              row.employeeId,
              row.name,
              row.age,
              row.gender,
              row.entryDate,
              row.center,
              row.selectionTag,
              row.jobLevel,
              row.position,
              row.educationTag,
              row.major,
              row.firstLine,
              row.elimination,
              province, // province：当前激活省区
              new Date(), // created_at
              new Date(), // updated_at
            );
          });

          const sql = `
            INSERT INTO employee (
              employee_id, name, age, gender, entry_date, center, selection_tag, job_level, position,
              education_tag, major, first_line, elimination, province, created_at, updated_at
            )
            VALUES ${values.join(', ')}
            ON CONFLICT (employee_id) DO UPDATE SET
              name = EXCLUDED.name,
              age = EXCLUDED.age,
              gender = EXCLUDED.gender,
              entry_date = EXCLUDED.entry_date,
              center = EXCLUDED.center,
              -- 不再更新 selection_tag 和 elimination，保留原值
              job_level = EXCLUDED.job_level,
              position = EXCLUDED.position,
              education_tag = EXCLUDED.education_tag,
              major = EXCLUDED.major,
              first_line = EXCLUDED.first_line,
              province = EXCLUDED.province,
              updated_at = EXCLUDED.updated_at;
          `;

          await tx.$executeRawUnsafe(sql, ...parameters);
        }
      });
    } catch (err: any) {
      errors.push(`数据库操作失败：${err.message}`);
      return { success: 0, errors };
    }

    return { success: validRows.length, errors };
  }
}
