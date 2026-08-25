import { Injectable } from '@nestjs/common';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';
import { DataExportService } from '../data-export.service';

@Injectable()
export class ExportInteractiveSkill implements ISkill {
  name = 'export_interactive';
  description = '多轮对话收集导出参数并生成 Excel';

  constructor(private readonly exportService: DataExportService) {}

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    // args 包含当前步骤和已收集的信息
    const { step, columns, rows, filename } = args;

    if (step === 'generate') {
      // 生成 Excel 并保存历史
      const buffer = await this.exportService.generateExcel(columns, rows, filename);
      // 保存历史
      await this.exportService.saveHistory({
        userId: context.userId,
        queryText: args.queryText || '',
        sqlText: args.sql,
        columns,
        excelFileName: filename,
      });
      return { success: true, data: { buffer: buffer.toString('base64'), filename } };
    }
    // 其他步骤可返回需要确认的信息
    return { success: true, data: { message: '请提供更详细的导出参数' } };
  }
}
