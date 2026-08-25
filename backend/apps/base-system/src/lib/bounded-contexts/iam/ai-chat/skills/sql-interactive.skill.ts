import { Injectable } from '@nestjs/common';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';
import { SqlService } from '../sql.service';

@Injectable()
export class SqlInteractiveSkill implements ISkill {
  name = 'sql_interactive';
  description = '执行 SQL 查询，若未确认则发起确认请求，确认后直接执行';

  constructor(private readonly sqlService: SqlService) {}

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    const { sql, confirmed } = args;

    if (!sql) {
      return { success: false, error: '缺少 SQL 语句' };
    }

    // 未确认：返回待确认状态，由 Agent 发送确认卡片
    if (!confirmed) {
      return {
        success: true,
        pendingConfirmation: {
          type: 'confirm_required',
          confirmationId: 'sql_confirm_' + Date.now(),
          operation: { sql },
          message: `即将执行 SQL：\n\`\`\`sql\n${sql}\n\`\`\``,
        },
        data: { sql },
      };
    }

    // 已确认：执行 SQL
    try {
      const result = await this.sqlService.executeQuery(sql);
      if (result.ok && result.rows.length > 0) {
        const columns = Object.keys(result.rows[0]);
        return {
          success: true,
          data: { columns, rows: result.rows, rowCount: result.rowCount },
        };
      }
      return { success: true, data: { columns: [], rows: [], rowCount: 0 } };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }
}
