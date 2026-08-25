import { Injectable } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

@Injectable()
export class SqlService {
  constructor(private prisma: PrismaService) {}

  async executeQuery(query: string): Promise<{ ok: boolean; rows: any[]; rowCount: number }> {
    const trimmed = query.trim().toUpperCase();
    if (!trimmed.startsWith('SELECT')) throw new Error('仅允许执行SELECT查询');
    const dangerous = ['INSERT', 'UPDATE', 'DELETE', 'DROP', 'ALTER', 'TRUNCATE', 'CREATE', 'EXEC'];
    for (const keyword of dangerous) {
      const regex = new RegExp(`\\b${keyword}\\b`, 'i');
      if (regex.test(query)) throw new Error(`查询包含禁止的关键字: ${keyword}`);
    }
    if (query.includes(';')) throw new Error('查询不允许包含多条语句');
    const safeQuery = query.replace(/;\s*$/, '');
    const rows = await this.prisma.$queryRawUnsafe(`${safeQuery} LIMIT 1000`);
    return { ok: true, rows: rows as any[], rowCount: (rows as any).length };
  }
}
