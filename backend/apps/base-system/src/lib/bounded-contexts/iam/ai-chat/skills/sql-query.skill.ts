import { Injectable } from '@nestjs/common';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';
import { SqlService } from '../sql.service';

@Injectable()
export class SqlQuerySkill implements ISkill {
  name = 'sql_query';
  description = '执行只读SELECT查询数据库';

  constructor(private readonly sqlService: SqlService) {}

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    const { query } = args;

    if (!query) {
      return { success: false, error: '缺少 SQL 查询语句' };
    }

    try {
      const result = await this.sqlService.executeQuery(query);
      if (result.ok && result.rows.length > 0) {
        const columns = Object.keys(result.rows[0]);
        context.onChunk({ type: 'table_data', columns, rows: result.rows, sql: query, rowCount: result.rowCount });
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
