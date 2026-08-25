import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ImportResignedStudentCommand } from './import-resigned-student.command';

@CommandHandler(ImportResignedStudentCommand)
export class ImportResignedStudentHandler implements ICommandHandler<
  ImportResignedStudentCommand,
  { success: number; errors: string[] }
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    command: ImportResignedStudentCommand,
  ): Promise<{ success: number; errors: string[] }> {
    const { rows } = command;
    let success = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        if (
          !row.employeeId ||
          !row.name ||
          !row.gender ||
          !row.entryDate ||
          !row.center ||
          !row.leaveDate
        ) {
          errors.push(`第 ${i + 2} 行：缺少必填字段`);
          continue;
        }

        // 工号唯一性检查
        const existing = await this.prisma.resignedStudent.findUnique({
          where: { employeeId: row.employeeId },
        });
        if (existing) {
          errors.push(`第 ${i + 2} 行：工号 ${row.employeeId} 已存在`);
          continue;
        }

        await this.prisma.resignedStudent.create({
          data: {
            employeeId: row.employeeId,
            name: row.name,
            gender: row.gender,
            entryDate: new Date(row.entryDate),
            center: row.center,
            leaveDate: new Date(row.leaveDate),
            leaveReason: row.leaveReason || null,
            selectionTag: row.selectionTag || null,
            position: row.position ?? null, // 新增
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
