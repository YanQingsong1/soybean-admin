import { Injectable } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { ProvinceCenterService } from '../province/province-center.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provinceCenterService: ProvinceCenterService,
  ) {}

  // 获取周期起止日期
  getPeriodDates(
    viewType: string,
    year: number,
    month?: number,
    quarter?: number,
  ) {
    let start: Date, end: Date;
    if (viewType === 'month') {
      const m = month || 1;
      start = new Date(year, m - 1, 1);
      end = new Date(year, m, 0, 23, 59, 59);
    } else if (viewType === 'quarter') {
      const q = quarter || 1;
      const qStartMonth = (q - 1) * 3;
      start = new Date(year, qStartMonth, 1);
      end = new Date(year, qStartMonth + 3, 0, 23, 59, 59);
    } else {
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31, 23, 59, 59);
    }
    const prevDay = new Date(start.getTime() - 86400000);
    return { start, end, prevDay };
  }

  // 匹配中心条件（使用动态省区名，替代硬编码 '河南省区'）
  async getCenterCondition(center: string, province: string) {
    // '省区' 或 '全部' 时：仅按 province 过滤，返回该省区全部数据
    if (center === '省区' || center === '全部' || !center) {
      return { province };
    }
    // 特定中心：按 province + center 模糊匹配
    return { province, center: { contains: center } };
  }

  // 入职人数（排除实习生）
  async getEntryCount(start: Date, end: Date, center: string, province: string) {
    return this.prisma.newStudentEntry.count({
      where: {
        entryDate: { gte: start, lte: end },
        position: { not: '实习生' },
        ...(await this.getCenterCondition(center, province)),
      },
    });
  }

  // 任命人数（排除O1和异动后岗位为实习生）
  async getAppointmentCount(start: Date, end: Date, center: string, province: string) {
    const where: any = {
      transferDate: { gte: start, lte: end },
      postLevel: { not: 'O1' },
      postPosition: { not: '实习生' },
      province,
    };
    if (center !== '省区' && center !== '全部' && center) {
      where.postCenter = { contains: center };
    }
    return this.prisma.promotion.count({ where });
  }

  // 周期末在职人数
  async getEndActiveCount(end: Date, center: string, province: string) {
    const targetCenter = center === '省区' || center === '全部' || !center ? '全部' : center;
    const record = await this.prisma.activeStudentCount.findFirst({
      where: { date: { lte: end }, center: targetCenter, province },
      orderBy: { date: 'desc' },
    });
    if (!record) return 0;
    return record.count;
  }

  // 周期初前一天在职人数
  async getPrevDayActiveCount(prevDay: Date, center: string, province: string) {
    const targetCenter = center === '省区' || center === '全部' || !center ? '全部' : center;
    const record = await this.prisma.activeStudentCount.findFirst({
      where: { date: prevDay, center: targetCenter, province },
    });
    if (!record) return 0;
    return record.count;
  }

  // 构建 periodKey
  private buildPeriodKey(
    viewType: string,
    year: number,
    month?: number,
    quarter?: number,
  ): string {
    if (viewType === 'month')
      return `${year}-${String(month || 1).padStart(2, '0')}`;
    if (viewType === 'quarter') return `${year}-Q${quarter || 1}`;
    return `${year}`;
  }

  // 获取核心指标
  async getSummary(
    viewType: string,
    year: number,
    center: string,
    month?: number,
    quarter?: number,
    province: string = 'henan',
  ) {
    const { start, end, prevDay } = this.getPeriodDates(
      viewType,
      year,
      month,
      quarter,
    );

    const entryCount = await this.getEntryCount(start, end, center, province);
    const appointmentCount = await this.getAppointmentCount(start, end, center, province);
    const endActive = await this.getEndActiveCount(end, center, province);
    const prevActive = await this.getPrevDayActiveCount(prevDay, center, province);

    const retentionRate =
      prevActive > 0
        ? (endActive + appointmentCount - entryCount) / prevActive
        : 0;
    const appointmentRate = prevActive > 0 ? appointmentCount / prevActive : 0;

    const periodKey = this.buildPeriodKey(viewType, year, month, quarter);
    const target = await this.prisma.dashboardTarget.findUnique({
      where: {
        dashboard_target_unique: {
          viewType,
          periodKey,
          center,
          province,
        },
      },
    });

    return {
      entryCount,
      retentionRate: Math.round(retentionRate * 10000) / 100,
      appointmentRate: Math.round(appointmentRate * 10000) / 100,
      entryTarget: target?.entryTarget || 0,
      retentionTarget: target?.retentionTarget || 0,
      appointmentTarget: target?.appointmentTarget || 0,
    };
  }

  // 入职趋势（按天统计）
  async getEntryTrend(startDate: string, endDate: string, centers: string[], province: string = 'henan') {
    let start: Date;
    let end: Date;

    if (startDate && !isNaN(new Date(startDate).getTime())) {
      start = new Date(startDate);
    } else {
      const d = new Date();
      d.setDate(1);
      start = d;
    }

    if (endDate && !isNaN(new Date(endDate).getTime())) {
      end = new Date(endDate);
    } else {
      end = new Date();
    }

    const results = [];
    for (const center of centers) {
      const where: any = { entryDate: { gte: start, lte: end }, province };
      if (center !== '全部') {
        where.center = { contains: center };
      }
      const data = await this.prisma.newStudentEntry.groupBy({
        by: ['entryDate'],
        where,
        _count: { id: true },
        orderBy: { entryDate: 'asc' },
      });
      results.push({
        center,
        data: data.map((d) => ({
          date: d.entryDate.toISOString().slice(0, 10),
          count: d._count.id,
        })),
      });
    }
    return results;
  }

  // ==================== 入职明细（不排除实习生，返回岗位名称） ====================
  async getEntryDetails(year: number, quarter?: number, month?: number, province: string = 'henan') {
    let start: Date, end: Date;
    if (month) {
      start = new Date(year, month - 1, 1);
      end = new Date(year, month, 0, 23, 59, 59);
    } else if (quarter) {
      const startMonth = (quarter - 1) * 3;
      start = new Date(year, startMonth, 1);
      end = new Date(year, startMonth + 3, 0, 23, 59, 59);
    } else {
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31, 23, 59, 59);
    }

    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const result = [];
    for (const center of centers) {
      const entries = await this.prisma.newStudentEntry.findMany({
        where: {
          entryDate: { gte: start, lte: end },
          center: { contains: center },
          province,
        },
        select: {
          employeeId: true,
          entryDate: true,
          name: true,
          position: true, // 新增：获取岗位名称
        },
        orderBy: { entryDate: 'asc' },
      });
      result.push({
        center,
        count: entries.length,
        list: entries.map((e) => ({
          employeeId: e.employeeId,
          date: e.entryDate.toISOString().slice(5, 10),
          name: e.name,
          position: e.position ?? null, // 返回岗位名称，可能为空
        })),
      });
    }
    return result;
  }

  // 指定日期范围的入职明细（同样不排除实习生，返回岗位名称）
  async getEntryDetailsByRange(
    startDate: string,
    endDate: string,
    centers: string[],
    province: string = 'henan',
  ) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    // 未传 centers 时动态获取当前省区的中心列表
    const centerList = centers.length > 0
      ? centers
      : await this.provinceCenterService.getCentersByProvince(province);
    const result = [];
    for (const center of centerList) {
      const entries = await this.prisma.newStudentEntry.findMany({
        where: {
          entryDate: { gte: start, lte: end },
          center: { contains: center },
          province,
        },
        select: {
          employeeId: true,
          entryDate: true,
          name: true,
          position: true,
        },
        orderBy: { entryDate: 'asc' },
      });
      result.push({
        center,
        count: entries.length,
        list: entries.map((e) => ({
          employeeId: e.employeeId,
          date: e.entryDate.toISOString().slice(5, 10),
          name: e.name,
          position: e.position ?? null,
        })),
      });
    }
    return result;
  }

  // 任命明细（按中心分组，排除O1和实习生）
  async getAppointmentDetails(year: number, quarter?: number, month?: number, province: string = 'henan') {
    let start: Date, end: Date;
    if (month) {
      start = new Date(year, month - 1, 1);
      end = new Date(year, month, 0, 23, 59, 59);
    } else if (quarter) {
      const startMonth = (quarter - 1) * 3;
      start = new Date(year, startMonth, 1);
      end = new Date(year, startMonth + 3, 0, 23, 59, 59);
    } else {
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31, 23, 59, 59);
    }

    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const result = [];

    for (const center of centers) {
      const where: any = {
        transferDate: { gte: start, lte: end },
        postLevel: { not: 'O1' },
        postPosition: { not: '实习生' },
        province,
      };
      where.postCenter = { contains: center };

      const entries = await this.prisma.promotion.findMany({
        where,
        select: {
          employeeId: true,
          transferDate: true,
          name: true,
          postPosition: true,
        },
        orderBy: { transferDate: 'asc' },
      });

      result.push({
        center,
        count: entries.length,
        list: entries.map((e) => ({
          employeeId: e.employeeId,
          date: e.transferDate.toISOString().slice(5, 10), // MM-DD
          name: e.name,
          postPosition: e.postPosition, // 异动后岗位
        })),
      });
    }

    return result;
  }

  // 任命分布（排除O1和实习生）
  async getAppointmentDistribution(
    center: string,
    year?: number,
    quarter?: number,
    month?: number,
    province: string = 'henan',
  ) {
    const where: any = {
      postLevel: { not: 'O1' },
      postPosition: { not: '实习生' },
      province,
    };

    // 时间过滤
    if (year) {
      let start: Date, end: Date;
      if (month) {
        start = new Date(year, month - 1, 1);
        end = new Date(year, month, 0, 23, 59, 59);
      } else if (quarter) {
        const startMonth = (quarter - 1) * 3;
        start = new Date(year, startMonth, 1);
        end = new Date(year, startMonth + 3, 0, 23, 59, 59);
      } else {
        start = new Date(year, 0, 1);
        end = new Date(year, 11, 31, 23, 59, 59);
      }
      where.transferDate = { gte: start, lte: end };
    }

    // 中心过滤：'省区' 或 '全部' 时不加中心条件，仅按 province 过滤
    if (center && center !== '省区' && center !== '全部') {
      where.postCenter = { contains: center };
    }

    const data = await this.prisma.promotion.groupBy({
      by: ['postPosition'],
      where,
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
    });
    return data.map((d) => ({ position: d.postPosition, count: d._count.id }));
  }

  // 选拔资格列表
  async getSelectionEligible(selectionDate: string, province?: string) {
    const date = new Date(selectionDate);
    const threshold = new Date(date.getTime() - 90 * 86400000);
    const where: any = { entryDate: { lte: threshold }, position: { not: '实习生' } };
    if (province) {
      where.province = province;
    }
    const entries = await this.prisma.activeStudent.findMany({
      where,
      select: { employeeId: true, name: true, entryDate: true, center: true, province: true },
      orderBy: { center: 'asc' },
    });
    return entries.map((e) => ({
      center: e.center.replace(/转运中心$/, ''),
      employeeId: e.employeeId,
      entryDate: e.entryDate.toISOString().slice(5, 10),
      name: e.name,
      province: e.province || 'henan',
    }));
  }

  // 目标设置 CRUD
  async saveTarget(data: {
    viewType: string;
    periodKey: string;
    center: string;
    entryTarget: number;
    retentionTarget: number;
    appointmentTarget: number;
    province?: string;
  }) {
    const province = data.province || 'henan';
    return this.prisma.dashboardTarget.upsert({
      where: {
        dashboard_target_unique: {
          viewType: data.viewType,
          periodKey: data.periodKey,
          center: data.center,
          province,
        },
      },
      update: {
        entryTarget: data.entryTarget,
        retentionTarget: data.retentionTarget,
        appointmentTarget: data.appointmentTarget,
      },
      create: {
        viewType: data.viewType,
        periodKey: data.periodKey,
        center: data.center,
        province,
        entryTarget: data.entryTarget,
        retentionTarget: data.retentionTarget,
        appointmentTarget: data.appointmentTarget,
      },
    });
  }

  async getTarget(viewType: string, periodKey: string, center: string, province: string = 'henan') {
    return this.prisma.dashboardTarget.findUnique({
      where: {
        dashboard_target_unique: { viewType, periodKey, center, province },
      },
    });
  }
}
