import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ImportPromotionCommand } from './import-promotion.command';

@CommandHandler(ImportPromotionCommand)
export class ImportPromotionHandler implements ICommandHandler<
  ImportPromotionCommand,
  { success: number; errors: string[] }
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    command: ImportPromotionCommand,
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
          !row.transferDate ||
          !row.transferType ||
          !row.preCenter ||
          !row.preLevel ||
          !row.prePosition ||
          !row.postCenter ||
          !row.postLevel ||
          !row.postPosition ||
          !row.status
        ) {
          errors.push(`第 ${i + 2} 行：缺少必填字段`);
          continue;
        }

        const existing = await this.prisma.promotion.findUnique({
          where: { employeeId: row.employeeId },
        });
        if (existing) {
          errors.push(`第 ${i + 2} 行：工号 ${row.employeeId} 已存在`);
          continue;
        }

        await this.prisma.promotion.create({
          data: {
            employeeId: row.employeeId,
            name: row.name,
            gender: row.gender,
            transferDate: new Date(row.transferDate),
            transferType: row.transferType,
            preCenter: row.preCenter,
            preLevel: row.preLevel,
            prePosition: row.prePosition,
            postCenter: row.postCenter,
            postLevel: row.postLevel,
            postPosition: row.postPosition,
            status: row.status,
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
