import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { WpsTokenService } from './wps-token.service';

/**
 * 人员盘点 WPS 双向同步
 *
 * 模式：脚本已保存在 AirScript 编辑器，后端通过 webhook 触发执行，
 *      数据通过 Context.argv 传入，脚本执行结果从 data.result 取回。
 *
 * 参考：https://blog.csdn.net/qq_53245353/article/details/163262417
 */
@Injectable()
export class WpsSyncService {
  private readonly logger = new Logger(WpsSyncService.name);

  constructor(
    private readonly tokenService: WpsTokenService,
    private readonly prisma: PrismaService,
  ) {}

  // ================================================================
  // A. 系统 → WPS
  // 后端把系统数据通过 Context.argv 传给脚本，脚本负责写入表格
  // ================================================================
  async syncToWps(): Promise<any> {
    this.tokenService.validateForSyncToWps();

    const reviews = await this.prisma.talentReview.findMany();

    const byTab: Record<string, any[]> = {};
    for (const r of reviews) {
      (byTab[r.tabCategory] ??= []).push({
        employeeId: r.employeeId,
        name: r.name,
        gender: r.gender,
        center: r.center,
        position: r.position,
        jobLevel: r.jobLevel,
        reviewStatus: r.reviewStatus,
        expectedDate: r.expectedDate,
        remarks: r.remarks,
      });
    }

    // 传给脚本的参数
    const argv = {
      direction: 'toWps',
      data: {
        主管: byTab['主管'] ?? [],
        组长: byTab['组长'] ?? [],
        四化人才: byTab['四化人才'] ?? [],
      },
    };

    const result = await this.tokenService.callScript(
      this.tokenService.syncToWpsWebhook,
      argv,
    );

    // 脚本 return 的统计信息在 data.result
    const scriptResult = this.extractResult(result);
    return scriptResult ?? { message: '同步完成', raw: result };
  }

  // ================================================================
  // B. WPS → 系统
  // 脚本读取表格数据并 return，后端从 data.result 取回并按工号更新
  // ================================================================
  async syncFromWps(): Promise<any> {
    this.tokenService.validateForSyncFromWps();

    const argv = { direction: 'fromWps' };

    const result = await this.tokenService.callScript(
      this.tokenService.syncFromWpsWebhook,
      argv,
    );

    // 诊断：打印 data.result 的信息
    const rawResult = result?.data?.result ?? result?.result;
    this.logger.debug(
      `data.result 类型: ${typeof rawResult}, 长度: ${typeof rawResult === 'string' ? rawResult.length : 'N/A'}, 前200字符: ${typeof rawResult === 'string' ? rawResult.slice(0, 200) : String(rawResult).slice(0, 200)}`,
    );

    const scriptResult = this.extractResult(result);
    if (!scriptResult || !scriptResult.sheets) {
      // 提取所有日志的 args 内容
      const rawLogs: any[] = result?.data?.logs ?? result?.logs ?? [];
      const logMessages = rawLogs.map((log: any) => (log?.args ?? []).join(' '));
      const debug = logMessages.join('\n').slice(0, 4000);
      throw new Error('从 WPS 获取数据失败：脚本未返回 sheets 数据。\n日志:\n' + debug);
    }

    let updated = 0;
    const sheets: any[] = scriptResult.sheets ?? [];
    const debugSheets: any[] = [];
    const debugMissing: string[] = [];

    // 先统计系统中有哪些工号
    const allReviews = await this.prisma.talentReview.findMany({
      select: { employeeId: true },
    });
    const existingEmpIds = new Set(allReviews.map((r) => r.employeeId));

    for (const sheetData of sheets) {
      const rows: any[] = sheetData.rows ?? [];
      let sheetMatched = 0;
      let sheetMissing = 0;

      for (const row of rows) {
        if (!row.employeeId) continue;

        // Excel 数值格式会丢掉前导0，补全到8位
        let empId = String(row.employeeId).trim();
        if (empId.length < 8 && /^\d+$/.test(empId)) {
          empId = empId.padStart(8, '0');
        }

        const existing = await this.prisma.talentReview.findUnique({
          where: { employeeId: empId },
        });
        if (!existing) {
          sheetMissing++;
          if (debugMissing.length < 5) debugMissing.push(empId);
          continue;
        }

        // 计算各字段的新值
        let newReviewStatus: string | null = null;
        let newExpectedDate: string | null = null;
        let newRemarks: string | null = null;
        let newPerformance: string | null = null;
        let hasReviewData = false;

        if (row.reviewStatus !== undefined && String(row.reviewStatus).trim()) {
          newReviewStatus = String(row.reviewStatus).trim();
          hasReviewData = true;
        }
        if (row.expectedDate !== undefined && String(row.expectedDate).trim()) {
          const expected = String(row.expectedDate).trim();
          if (/^\d+(\.\d+)?$/.test(expected)) {
            newExpectedDate = this.excelSerialToIso(Number(expected));
            hasReviewData = true;
          } else {
            const d = new Date(expected);
            if (!isNaN(d.getTime())) {
              newExpectedDate = d.toISOString();
              hasReviewData = true;
            }
          }
        }
        if (row.remarks !== undefined && String(row.remarks).trim()) {
          newRemarks = String(row.remarks).trim();
          hasReviewData = true;
        }
        if (row.performanceText !== undefined && String(row.performanceText).trim()) {
          newPerformance = String(row.performanceText).trim();
        }

        // 将日期值统一转为 YYYY-MM-DD 字符串用于对比
        const toDateStr = (v: any): string => {
          if (v === null || v === undefined || v === '') return '';
          if (v instanceof Date) {
            const y = v.getFullYear();
            const m = String(v.getMonth() + 1).padStart(2, '0');
            const d = String(v.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
          }
          if (typeof v === 'string' && v.length >= 10) return v.substring(0, 10);
          return String(v);
        };

        // 对比三个关键字段是否有变化（决定是否更新 updatedAt）
        const reviewChanged =
          (newReviewStatus ?? '') !== (existing.reviewStatus ?? '') ||
          toDateStr(newExpectedDate) !== toDateStr(existing.expectedDate) ||
          (newRemarks ?? '') !== (existing.remarks ?? '');
        const perfChanged =
          (newPerformance ?? '') !== (existing.performance ?? '');

        if (!reviewChanged && !perfChanged) {
          sheetMatched++; // 无任何变化
          continue;
        }

        if (reviewChanged) {
          // 三个关键字段有变化 → Prisma update（触发 @updatedAt）
          const toUpdate: any = {};
          if (newReviewStatus !== null) toUpdate.reviewStatus = newReviewStatus;
          if (newExpectedDate !== null) toUpdate.expectedDate = newExpectedDate;
          if (newRemarks !== null) toUpdate.remarks = newRemarks;
          if (newPerformance !== null) toUpdate.performance = newPerformance;
          await this.prisma.talentReview.update({
            where: { id: existing.id },
            data: toUpdate,
          });
        } else if (perfChanged && newPerformance !== null) {
          // 仅绩效变化 → 原生SQL更新（不触发 @updatedAt）
          await this.prisma.$executeRaw`UPDATE talent_review SET performance = ${newPerformance} WHERE id = ${existing.id}`;
        }

        updated++;
        sheetMatched++;
      }

      debugSheets.push({
        sheet: sheetData.sheet,
        total: rows.length,
        matched: sheetMatched,
        missing: sheetMissing,
      });
    }

    return {
      message: '已按工号批量更新，无新增无删除',
      updated,
      debug: {
        systemTotal: allReviews.length,
        systemEmpIdsSample: Array.from(existingEmpIds).slice(0, 5),
        missingSample: debugMissing,
        sheets: debugSheets,
      },
    };
  }

  /**
   * 从 AirScript 返回结果中提取脚本 return 的数据
   * 返回结构：{ data: { result: <脚本return值>, logs: [...] }, status, error }
   *
   * 提取顺序：
   * 1. data.result（string → JSON.parse）
   * 2. data.logs[].args 中查找 JSON 字符串
   * 3. data.logs[].args 中查找单条非空字符串
   */
  private extractResult(resp: any): any | null {
    if (!resp) return null;
    const data = resp?.data ?? resp;
    const result = data?.result ?? resp?.result;

    // 1) 直接从 result 取
    if (result != null) {
      if (typeof result === 'string') {
        const parsed = this.tryParseJson(result);
        if (parsed) return parsed;
      } else if (typeof result === 'object') {
        return result;
      }
    }

    // 2) 从 logs 里找 JSON
    //    只从包含 "direction" 且以 { 开头的日志条目中提取（避免拼接错误）
    const logs: any[] = data?.logs ?? [];
    for (const log of logs) {
      const args: any[] = log?.args ?? [];
      for (const arg of args) {
        if (typeof arg === 'string' && arg.trim().startsWith('{') && arg.includes('"direction"')) {
          const parsed = this.tryParseJson(arg);
          if (parsed && typeof parsed === 'object' && (parsed.direction || parsed.sheets || parsed.summary)) {
            return parsed;
          }
        }
      }
    }

    // 3) 降级：raw 字符串
    if (typeof result === 'string' && result.trim() && result.trim() !== '[Undefined]') {
      return { raw: result };
    }
    return null;
  }

  private tryParseJson(s: string): any | null {
    if (!s || typeof s !== 'string') return null;
    const trimmed = s.trim();
    if (!trimmed || trimmed === '[Undefined]') return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      // 尝试提取其中的 JSON 片段
      const m = trimmed.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          return JSON.parse(m[0]);
        } catch {
          // ignore
        }
      }
      return null;
    }
  }

  /**
   * Excel 日期序列号转 ISO
   */
  private excelSerialToIso(serial: number): string | null {
    if (!serial || isNaN(serial)) return null;
    const epoch = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(epoch.getTime() + Math.floor(serial) * 86400_000);
    if (isNaN(d.getTime())) return null;
    return d.toISOString();
  }
}
