import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ImportActiveStudentCommand } from './import-active-student.command';

@CommandHandler(ImportActiveStudentCommand)
export class ImportActiveStudentHandler implements ICommandHandler<
  ImportActiveStudentCommand,
  { success: number; errors: string[] }
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    command: ImportActiveStudentCommand,
  ): Promise<{ success: number; errors: string[] }> {
    const { rows, latestRecordDate } = command;
    let success = 0;
    const errors: string[] = [];

    // 1. 逐行导入在职数据（新增或更新）
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        if (
          !row.employeeId ||
          !row.name ||
          !row.gender ||
          !row.entryDate ||
          !row.center
        ) {
          errors.push(`第 ${i + 2} 行：缺少必填字段`);
          continue;
        }

        const existing = await this.prisma.activeStudent.findUnique({
          where: { employeeId: row.employeeId },
        });

        if (existing) {
          await this.prisma.activeStudent.update({
            where: { id: existing.id },
            data: {
              name: row.name,
              gender: row.gender,
              entryDate: new Date(row.entryDate),
              center: row.center,
              position: row.position ?? null,
              latestRecordDate: latestRecordDate,
            },
          });
        } else {
          await this.prisma.activeStudent.create({
            data: {
              employeeId: row.employeeId,
              name: row.name,
              gender: row.gender,
              entryDate: new Date(row.entryDate),
              center: row.center,
              selectionTag: row.selectionTag || null,
              position: row.position ?? null,
              latestRecordDate: latestRecordDate,
            },
          });
        }
        success++;
      } catch (err) {
        errors.push(`第 ${i + 2} 行：${err.message}`);
      }
    }

    // 2. 重新计算全量在职人数（倒推逻辑）
    await this.recalculateAll();

    return { success, errors };
  }

  // ================== 倒推计算在职人数（字符串日期版，修正后） ==================
  public async recalculateAll() {
    const centers = ['郑州', '漯河', '商丘', '新乡'];
    const cleanCenter = (raw: string) => raw.replace(/转运中心$/, '').trim();

    // 工具：Date 对象 → 本地日期字符串 'YYYY-MM-DD'
    const toDateStr = (d: Date): string => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    // 工具：给定 'YYYY-MM-DD'，返回后一天的日期字符串
    const addOneDay = (dateStr: string): string => {
      const parts = dateStr.split('-').map(Number);
      const d = new Date(parts[0], parts[1] - 1, parts[2] + 1);
      return toDateStr(d);
    };

    // ---------- 1. 当前各中心非实习生的在职人数（基准） ----------
    const activeStudents = await this.prisma.activeStudent.findMany({
      where: { position: { not: '实习生' } },
      select: { center: true },
    });
    const baseCounts: Record<string, number> = {
      郑州: 0,
      漯河: 0,
      商丘: 0,
      新乡: 0,
    };
    for (const s of activeStudents) {
      const city = cleanCenter(s.center);
      if (baseCounts[city] !== undefined) {
        baseCounts[city]++;
      }
    }

    // ---------- 2. 聚合历史事件 ----------
    // 入职（非实习生）
    const entries = await this.prisma.newStudentEntry.findMany({
      where: { position: { not: '实习生' } },
      select: { entryDate: true, center: true },
    });
    const entryMap = this.groupByDateAndCenter(
      entries,
      'entryDate',
      cleanCenter,
      centers,
      toDateStr,
    );

    // 离职（非实习生）
    const resigns = await this.prisma.resignedStudent.findMany({
      where: { position: { not: '实习生' } },
      select: { leaveDate: true, center: true },
    });
    const leaveMap = this.groupByDateAndCenter(
      resigns,
      'leaveDate',
      cleanCenter,
      centers,
      toDateStr,
    );

    // 晋升异动
    const promotions = await this.prisma.promotion.findMany({
      select: {
        transferDate: true,
        preCenter: true,
        postCenter: true,
        prePosition: true,
        postPosition: true,
      },
    });
    const promoOutMap = new Map<string, Map<string, number>>();
    const promoInMap = new Map<string, Map<string, number>>();

    for (const p of promotions) {
      const dateStr = toDateStr(p.transferDate);

      // 离开原中心（异动前岗位非实习生）
      if (p.prePosition && p.prePosition !== '实习生') {
        const preC = cleanCenter(p.preCenter);
        if (centers.includes(preC)) {
          if (!promoOutMap.has(dateStr)) promoOutMap.set(dateStr, new Map());
          const m = promoOutMap.get(dateStr)!;
          m.set(preC, (m.get(preC) || 0) + 1);
        }
      }

      // 进入新中心（⭐️仅统计岗位为“中心新锐生”的人员）
      if (p.postPosition && p.postPosition === '中心新锐生') {
        const postC = cleanCenter(p.postCenter);
        if (centers.includes(postC)) {
          if (!promoInMap.has(dateStr)) promoInMap.set(dateStr, new Map());
          const m = promoInMap.get(dateStr)!;
          m.set(postC, (m.get(postC) || 0) + 1);
        }
      }
    }

    // ---------- 3. 构建日期序列（从最早事件日 → 昨天） ----------
    const allEventDates = [
      ...Array.from(entryMap.keys()),
      ...Array.from(leaveMap.keys()),
      ...Array.from(promoOutMap.keys()),
      ...Array.from(promoInMap.keys()),
    ].sort();

    const todayStr = toDateStr(new Date());
    const yesterdayStr = toDateStr(new Date(Date.now() - 86400000));

    let startDateStr =
      allEventDates.length > 0 ? allEventDates[0] : yesterdayStr;
    const endDateStr = yesterdayStr;

    const dateStrList: string[] = [];
    let cur = startDateStr;
    while (cur <= endDateStr) {
      dateStrList.push(cur);
      cur = addOneDay(cur);
    }

    // ---------- 调试日志（仅统计至 2026-01-01，含当日） ----------
    let entrySum = 0;
    for (const [date, m] of entryMap) {
      if (date <= '2026-01-01') entrySum += m.get('郑州') || 0;
    }
    console.log('非实习生入职总数(郑州)（至2026-01-01）:', entrySum);

    let leaveSum = 0;
    for (const [date, m] of leaveMap) {
      if (date <= '2026-01-01') leaveSum += m.get('郑州') || 0;
    }
    console.log('非实习生离职总数(郑州)（至2026-01-01）:', leaveSum);

    let outSum = 0;
    for (const [date, m] of promoOutMap) {
      if (date <= '2026-01-01') outSum += m.get('郑州') || 0;
    }
    console.log('异动离开总数(郑州)（至2026-01-01）:', outSum);

    let inSum = 0;
    for (const [date, m] of promoInMap) {
      if (date <= '2026-01-01') inSum += m.get('郑州') || 0;
    }
    console.log('异动进入总数(郑州)（仅中心新锐生，至2026-01-01）:', inSum);
    // ---------- 调试日志结束 ----------

    // ---------- 4. 倒推计算 ----------
    await this.prisma.activeStudentCount.deleteMany({});

    const counts: Record<string, number> = { ...baseCounts };

    for (let i = dateStrList.length - 1; i >= 0; i--) {
      const dateStr = dateStrList[i];

      const eMap = entryMap.get(dateStr) || new Map();
      const lMap = leaveMap.get(dateStr) || new Map();
      const outMap = promoOutMap.get(dateStr) || new Map();
      const inMap = promoInMap.get(dateStr) || new Map();

      // 反推当天人数
      for (const center of centers) {
        counts[center] =
          counts[center] +
          (outMap.get(center) || 0) +
          (lMap.get(center) || 0) -
          (eMap.get(center) || 0) -
          (inMap.get(center) || 0);
      }

      const total = centers.reduce((sum, c) => sum + counts[c], 0);
      // 规范化结构：每个中心一行 + "全部"汇总行
      const dateObj = new Date(dateStr + 'T12:00:00.000Z');
      for (const center of centers) {
        await this.prisma.activeStudentCount.create({
          data: {
            date: dateObj,
            province: 'henan',
            center,
            count: counts[center],
          },
        });
      }
      await this.prisma.activeStudentCount.create({
        data: {
          date: dateObj,
          province: 'henan',
          center: '全部',
          count: total,
        },
      });
    }
  }

  // ---------- 辅助方法 ----------
  private groupByDateAndCenter(
    items: any[],
    dateField: string,
    cleanFn: (s: string) => string,
    centers: string[],
    toDateStr: (d: Date) => string,
  ): Map<string, Map<string, number>> {
    const map = new Map<string, Map<string, number>>();
    for (const item of items) {
      const dateStr = toDateStr(item[dateField]);
      if (!map.has(dateStr)) map.set(dateStr, new Map());
      const center = cleanFn(item.center);
      if (centers.includes(center)) {
        const m = map.get(dateStr)!;
        m.set(center, (m.get(center) || 0) + 1);
      }
    }
    return map;
  }
}
