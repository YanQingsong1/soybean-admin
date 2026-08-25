import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ImportNewStudentEntryCommand } from './import-new-student-entry.command';

@CommandHandler(ImportNewStudentEntryCommand)
export class ImportNewStudentEntryHandler implements ICommandHandler<
  ImportNewStudentEntryCommand,
  { success: number; errors: string[] }
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    command: ImportNewStudentEntryCommand,
  ): Promise<{ success: number; errors: string[] }> {
    const { rows } = command;
    let success = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        // 校验必填字段（不包含 position，因为岗位名称可选）
        if (
          !row.employeeId ||
          !row.name ||
          !row.gender ||
          !row.entryDate ||
          !row.status ||
          !row.center // 修复：添加了缺失的 || ？ 不，这里就是最后一个条件，无需 ||
        ) {
          errors.push(`第 ${i + 2} 行：缺少必填字段`);
          continue;
        }

        // 检查工号是否已存在（重复工号报错）
        const existing = await this.prisma.newStudentEntry.findUnique({
          where: { employeeId: row.employeeId },
        });
        if (existing) {
          errors.push(`第 ${i + 2} 行：工号 ${row.employeeId} 已存在`);
          continue;
        }

        // 新增记录，position 可以为 null
        await this.prisma.newStudentEntry.create({
          data: {
            employeeId: row.employeeId,
            name: row.name,
            gender: row.gender,
            entryDate: new Date(row.entryDate),
            status: row.status,
            center: row.center,
            selectionTag: row.selectionTag || null,
            position: row.position ?? null, // 使用 ?? 确保 null 被正确传递
          },
        });
        success++;
      } catch (err) {
        errors.push(`第 ${i + 2} 行：${err.message}`);
      }
    }
    return { success, errors };
  }
}
