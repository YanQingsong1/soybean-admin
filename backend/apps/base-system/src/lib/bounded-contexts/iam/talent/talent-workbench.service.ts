import { Injectable } from '@nestjs/common';
import { pinyin } from 'pinyin-pro';

import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { ProvinceCenterService } from '../province/province-center.service';

@Injectable()
export class TalentWorkbenchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provinceCenterService: ProvinceCenterService,
  ) {}

  // ========== 通用辅助 ==========
  private getEducationExcludeFilter() {
    return {
      NOT: {
        OR: [
          { educationTag: { contains: '民办' } },
          { educationTag: { contains: '中专' } },
          { educationTag: { contains: '高中' } },
          { educationTag: { contains: '大专' } },
          { educationTag: { contains: '初中' } },
          { educationTag: null },
        ],
      },
    };
  }

  private parsePagination(params: { page?: any; pageSize?: any }) {
    const page = Number(params.page) || 1;
    const pageSize = Number(params.pageSize) || 20;
    return { page, pageSize };
  }

  /**
   * 构造"省区本级"筛选条件：province 匹配、排除该省区各中心
   * 替代原来 where.center = '河南省区' 的硬编码逻辑
   */
  private async getProvinceLevelFilter(province: string) {
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    if (centers.length === 0) {
      return { province };
    }
    return {
      AND: [
        { province },
        { NOT: { OR: centers.map((c) => ({ center: { contains: c } })) } },
      ],
    };
  }

  // ==================== 育模块 ====================
  async syncTrainingNonOpSupervisor() {
    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          {
            OR: [
              { jobLevel: { contains: 'P' } },
              { jobLevel: { contains: 'T' } },
              { jobLevel: { contains: 'PG' } },
              { jobLevel: { contains: 'TG' } },
            ],
          },
          { NOT: { position: { contains: '操作主管' } } },
          this.getEducationExcludeFilter(),
        ],
      },
    });
    await this.syncTrainingByList(employees, '非操作主管');
    return { synced: employees.length };
  }

  async syncTrainingOpSupervisor() {
    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          { position: { contains: '操作组长' } },
          this.getEducationExcludeFilter(),
        ],
      },
    });
    await this.syncTrainingByList(employees, '操作主管');
    return { synced: employees.length };
  }

  async syncTrainingNewTalent() {
    const employees = await this.prisma.employee.findMany({
      where: { position: { contains: '中心新锐生' } },
    });
    await this.syncTrainingByList(employees, '新锐生');
    return { synced: employees.length };
  }

  private async syncTrainingByList(employees: any[], tabCategory: string) {
    const existingIds = await this.prisma.talentTraining.findMany({
      where: { tabCategory },
      select: { employeeId: true },
    });
    const existingSet = new Set(existingIds.map((e) => e.employeeId));
    const newIds = employees.map((e) => e.employeeId);

    const toAdd = employees.filter((e) => !existingSet.has(e.employeeId));
    const toRemove = [...existingSet].filter((id) => !newIds.includes(id));

    await this.prisma.$transaction([
      ...toAdd.map((e) =>
        this.prisma.talentTraining.create({
          data: {
            employeeId: e.employeeId,
            name: e.name,
            gender: e.gender,
            entryDate: e.entryDate,
            center: e.center,
            province: e.province || 'henan',
            position: e.position,
            educationTag: e.educationTag,
            firstLine: e.firstLine,
            trainingStatus: null,
            trainingStartTime: new Date(),
            tabCategory,
          },
        }),
      ),
      this.prisma.talentTraining.deleteMany({
        where: { employeeId: { in: toRemove }, tabCategory },
      }),
    ]);
  }

  async listTraining(params: {
    tab: string;
    center?: string;
    status?: string;
    page: any;
    pageSize: any;
    province?: string;
  }) {
    const { page, pageSize } = this.parsePagination(params);
    const where: any = { tabCategory: params.tab };
    if (params.center && params.center !== '全部') {
      if (params.center === '省区') {
        Object.assign(where, await this.getProvinceLevelFilter(params.province || 'henan'));
      } else {
        where.center = { contains: params.center };
      }
    }
    if (params.status) where.trainingStatus = params.status;

    const [records, total] = await Promise.all([
      this.prisma.talentTraining.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.talentTraining.count({ where }),
    ]);
    return { records, total };
  }

  async updateTrainingItem(id: number, data: any) {
    return this.prisma.talentTraining.update({ where: { id }, data });
  }

  // ==================== 任模块 ====================
  async listAppointments(params: {
    center?: string;
    selectionTag?: string;
    page: any;
    pageSize: any;
    province?: string;
  }) {
    const { page, pageSize } = this.parsePagination(params);
    const where: any = {};
    if (params.center && params.center !== '全部') {
      if (params.center === '省区') {
        Object.assign(where, await this.getProvinceLevelFilter(params.province || 'henan'));
      } else {
        where.center = { contains: params.center };
      }
    }
    if (params.selectionTag)
      where.selectionTag = { contains: params.selectionTag };

    const [records, total] = await Promise.all([
      this.prisma.talentAppointment.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.talentAppointment.count({ where }),
    ]);
    return { records, total };
  }

  async createAppointment(data: any) {
    return this.prisma.talentAppointment.create({ data });
  }

  /**
   * 同步任命（全量）：
   *  条件A：selectionTag 包含"组长" 且 position 包含"中心新锐生"
   *  条件B：selectionTag 包含"主管" 且 jobLevel 不包含"M"
   * 匹配的员工 → upsert 到 talentAppointment（保留 appointmentTime / appointedPosition）
   * 不匹配的（已存在但不在匹配列表）→ 删除
   */
  async syncAppointment() {
    const employees = await this.prisma.employee.findMany({
      where: {
        OR: [
          {
            AND: [
              { selectionTag: { contains: '组长' } },
              { position: { contains: '中心新锐生' } },
            ],
          },
          {
            AND: [
              { selectionTag: { contains: '主管' } },
              { jobLevel: { not: { contains: 'M' } } },
            ],
          },
        ],
      },
    });

    const matchedIds = employees.map((e) => e.employeeId);

    // 查找 appointment 表中已存在但不在匹配列表内的记录 → 待删除
    const toRemove = await this.prisma.talentAppointment.findMany({
      where: { employeeId: { notIn: matchedIds } },
      select: { employeeId: true },
    });
    const removeIds = toRemove.map((r) => r.employeeId);

    await this.prisma.$transaction([
      // 1) 匹配的 → upsert（保留用户已维护的 appointmentTime / appointedPosition）
      ...employees.map((emp) =>
        this.prisma.talentAppointment.upsert({
          where: { employeeId: emp.employeeId },
          create: {
            employeeId: emp.employeeId,
            name: emp.name,
            gender: emp.gender,
            entryDate: emp.entryDate,
            center: emp.center,
            province: emp.province || 'henan',
            position: emp.position,
            educationTag: emp.educationTag,
            firstLine: emp.firstLine,
            selectionTag: emp.selectionTag,
          },
          update: {
            name: emp.name,
            gender: emp.gender,
            entryDate: emp.entryDate,
            center: emp.center,
            province: emp.province || 'henan',
            position: emp.position,
            educationTag: emp.educationTag,
            firstLine: emp.firstLine,
            selectionTag: emp.selectionTag,
          },
        }),
      ),
      // 2) 不匹配的 → 删除
      this.prisma.talentAppointment.deleteMany({
        where: { employeeId: { in: removeIds } },
      }),
    ]);

    return { synced: employees.length, removed: removeIds.length };
  }

  async updateAppointment(id: number, data: any) {
    return this.prisma.talentAppointment.update({ where: { id }, data });
  }

  async deleteAppointment(id: number) {
    return this.prisma.talentAppointment.delete({ where: { id } });
  }

  // ==================== 淘汰中模块 ====================
  async listEliminations(params: {
    tabCategory?: string;
    center?: string;
    page: any;
    pageSize: any;
    province?: string;
  }) {
    const { page, pageSize } = this.parsePagination(params);
    const where: any = {};
    if (params.tabCategory) where.tabCategory = params.tabCategory;
    if (params.center && params.center !== '全部') {
      if (params.center === '省区') {
        Object.assign(where, await this.getProvinceLevelFilter(params.province || 'henan'));
      } else {
        where.center = { contains: params.center };
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.talentElimination.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.talentElimination.count({ where }),
    ]);
    return { records, total };
  }

  async createElimination(data: any) {
    return this.prisma.talentElimination.create({ data });
  }

  async updateElimination(id: number, data: any) {
    return this.prisma.talentElimination.update({ where: { id }, data });
  }

  async deleteElimination(id: number) {
    return this.prisma.talentElimination.delete({ where: { id } });
  }

  // ==================== 淘汰池模块 ====================
  async syncEliminationPool(tabCategory: string) {
    let baseCondition: any = {};
    if (tabCategory === '主管') {
      baseCondition = {
        OR: [
          { jobLevel: { in: ['M1', 'M2', 'M3'] } },
          { position: { contains: '城市片区经理' } },
        ],
      };
    } else if (tabCategory === '组长') {
      baseCondition = { position: { contains: '操作组长' } };
    } else if (tabCategory === '四化人才') {
      baseCondition = {
        OR: [
          { jobLevel: { contains: 'P' } },
          { jobLevel: { contains: 'T' } },
          { jobLevel: { contains: 'PG' } },
          { jobLevel: { contains: 'TG' } },
        ],
      };
    }

    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          baseCondition,
          {
            OR: [
              {
                educationTag: { in: ['民办', '中专', '高中', '大专', '初中'] },
              },
              { educationTag: null },
            ],
          },
        ],
      },
    });

    const existing = await this.prisma.talentEliminationPool.findMany({
      where: { tabCategory },
    });
    const existingMap = new Map(
      existing.map((e) => [e.employeeId, e.isEliminated]),
    );

    await this.prisma.$transaction(
      employees.map((emp) => {
        const oldEliminated = existingMap.get(emp.employeeId) ?? false;
        return this.prisma.talentEliminationPool.upsert({
          where: { employeeId: emp.employeeId },
          create: {
            employeeId: emp.employeeId,
            name: emp.name,
            gender: emp.gender,
            entryDate: emp.entryDate,
            center: emp.center,
            province: emp.province || 'henan',
            position: emp.position,
            educationTag: emp.educationTag,
            firstLine: emp.firstLine,
            isEliminated: false,
            tabCategory,
          },
          update: {
            name: emp.name,
            gender: emp.gender,
            entryDate: emp.entryDate,
            center: emp.center,
            province: emp.province || 'henan',
            position: emp.position,
            educationTag: emp.educationTag,
            firstLine: emp.firstLine,
            // 不更新 isEliminated
          },
        });
      }),
    );

    return { synced: employees.length };
  }

  async listEliminationPool(params: {
    tabCategory?: string;
    center?: string;
    page: any;
    pageSize: any;
    province?: string;
  }) {
    const { page, pageSize } = this.parsePagination(params);
    const where: any = {};
    if (params.tabCategory) where.tabCategory = params.tabCategory;
    if (params.center && params.center !== '全部') {
      if (params.center === '省区') {
        Object.assign(where, await this.getProvinceLevelFilter(params.province || 'henan'));
      } else {
        where.center = { contains: params.center };
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.talentEliminationPool.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.talentEliminationPool.count({ where }),
    ]);
    return { records, total };
  }

  async markEliminated(id: number) {
    const pool = await this.prisma.talentEliminationPool.findUnique({
      where: { id },
    });
    if (!pool) throw new Error('记录不存在');
    await this.prisma.$transaction([
      this.prisma.talentEliminationPool.update({
        where: { id },
        data: { isEliminated: true },
      }),
      this.prisma.talentElimination.upsert({
        where: { employeeId: pool.employeeId },
        create: {
          employeeId: pool.employeeId,
          name: pool.name,
          gender: pool.gender,
          entryDate: pool.entryDate,
          center: pool.center,
          province: pool.province || 'henan',
          position: pool.position,
          educationTag: pool.educationTag,
          firstLine: pool.firstLine,
          tabCategory: pool.tabCategory,
        },
        update: {},
      }),
    ]);
  }

  async updateEliminationPoolItem(id: number, data: any) {
    return this.prisma.talentEliminationPool.update({
      where: { id },
      data,
    });
  }

  async cancelEliminated(id: number) {
    return this.prisma.talentEliminationPool.update({
      where: { id },
      data: { isEliminated: false },
    });
  }

  // ==================== 人员盘点模块 ====================
  /**
   * 同步人员盘点（按岗位 tab）：
   *  主管：jobLevel in ['M1','M2','M3'] 或 position 包含 '城市片区经理'
   *  组长：position 包含 '操作组长'
   *  四化人才：jobLevel 包含 P/T/PG/TG
   * 匹配员工 → upsert 到 talentReview（保留 reviewStatus / expectedDate / remarks / performance）
   * 不匹配的（已存在但不在匹配列表）→ 删除
   */
  async syncReview(tabCategory: string) {
    let baseCondition: any = {};
    if (tabCategory === '主管') {
      baseCondition = {
        OR: [
          { jobLevel: { in: ['M1', 'M2', 'M3'] } },
          { position: { contains: '城市片区经理' } },
        ],
      };
    } else if (tabCategory === '组长') {
      baseCondition = { position: { contains: '操作组长' } };
    } else if (tabCategory === '四化人才') {
      baseCondition = {
        OR: [
          { jobLevel: { contains: 'P' } },
          { jobLevel: { contains: 'T' } },
          { jobLevel: { contains: 'PG' } },
          { jobLevel: { contains: 'TG' } },
        ],
      };
    } else {
      return { synced: 0, removed: 0 };
    }

    const employees = await this.prisma.employee.findMany({
      where: baseCondition,
    });
    const matchedIds = employees.map((e) => e.employeeId);

    // 查询现有盘点记录（全表，不加tabCategory过滤），避免唯一约束冲突
    const existingReviews = await this.prisma.talentReview.findMany();
    const existingMap = new Map(existingReviews.map((r) => [r.employeeId, r]));

    const toCreate: any[] = [];
    const toUpdate: any[] = [];
    let unchangedCount = 0;

    for (const emp of employees) {
      const existing = existingMap.get(emp.employeeId);
      if (!existing) {
        // 新增
        toCreate.push({
          employeeId: emp.employeeId,
          name: emp.name,
          gender: emp.gender,
          entryDate: emp.entryDate,
          center: emp.center,
          province: emp.province || 'henan',
          position: emp.position,
          jobLevel: emp.jobLevel,
          educationTag: emp.educationTag,
          selectionTag: emp.selectionTag,
          firstLine: emp.firstLine,
          tabCategory,
        });
      } else {
        // 对比关键字段，只在有变化时才更新（避免触发 updatedAt 变化）
        // 日期字段仅对比 YYYY-MM-DD，忽略时间分量
        const normalize = (v: any): string => {
          if (v === null || v === undefined) return '';
          if (v instanceof Date) {
            const y = v.getFullYear();
            const m = String(v.getMonth() + 1).padStart(2, '0');
            const d = String(v.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
          }
          return String(v);
        };
        const fieldsToCompare = [
          'name', 'gender', 'entryDate', 'center', 'position',
          'jobLevel', 'educationTag', 'selectionTag', 'firstLine', 'tabCategory',
        ] as const;
        let hasChange = false;
        for (const f of fieldsToCompare) {
          const existingVal = normalize((existing as any)[f]);
          const newVal = normalize(f === 'tabCategory' ? tabCategory : (emp as any)[f]);
          if (existingVal !== newVal) {
            hasChange = true;
            break;
          }
        }
        if (hasChange) {
          toUpdate.push({
            where: { id: existing.id },
            data: {
              name: emp.name,
              gender: emp.gender,
              entryDate: emp.entryDate,
              center: emp.center,
              province: emp.province || 'henan',
              position: emp.position,
              jobLevel: emp.jobLevel,
              educationTag: emp.educationTag,
              selectionTag: emp.selectionTag,
              firstLine: emp.firstLine,
              tabCategory,
            },
          });
        } else {
          unchangedCount++;
        }
      }
    }

    const toRemove = await this.prisma.talentReview.findMany({
      where: { employeeId: { notIn: matchedIds }, tabCategory },
      select: { employeeId: true },
    });
    const removeIds = toRemove.map((r) => r.employeeId);

    await this.prisma.$transaction([
      ...toCreate.map((data) => this.prisma.talentReview.create({ data })),
      ...toUpdate.map((u) => this.prisma.talentReview.update(u)),
      this.prisma.talentReview.deleteMany({
        where: { employeeId: { in: removeIds }, tabCategory },
      }),
    ]);

    return {
      synced: employees.length,
      removed: removeIds.length,
      created: toCreate.length,
      updated: toUpdate.length,
      unchanged: unchangedCount,
    };
  }

  async listReviews(params: {
    tabCategory?: string;
    center?: string;
    reviewStatus?: string | string[];
    keyword?: string;
    page: any;
    pageSize: any;
    province?: string;
  }) {
    const { page, pageSize } = this.parsePagination(params);
    const where: any = {};
    if (params.tabCategory) where.tabCategory = params.tabCategory;
    if (params.center && params.center !== '全部') {
      if (params.center === '省区') {
        Object.assign(where, await this.getProvinceLevelFilter(params.province || 'henan'));
      } else {
        where.center = { contains: params.center };
      }
    }
    // 评估多选筛选
    if (params.reviewStatus) {
      const statuses = Array.isArray(params.reviewStatus)
        ? params.reviewStatus
        : String(params.reviewStatus).split(',');
      const hasNull = statuses.includes('null') || statuses.includes('');
      const realStatuses = statuses.filter((s) => s && s !== 'null');
      const orCond: any[] = [];
      if (realStatuses.length > 0) {
        orCond.push({ reviewStatus: { in: realStatuses } });
      }
      if (hasNull) {
        orCond.push({ reviewStatus: null });
      }
      if (orCond.length > 0) {
        where.OR = orCond;
      }
    }

    // ===== 拼音/姓名搜索 =====
    const keyword = (params.keyword || '').trim();
    if (keyword) {
      const hasChinese = /[\u4e00-\u9fa5]/.test(keyword);
      if (hasChinese) {
        // 包含中文：直接按姓名模糊匹配
        where.name = { contains: keyword };
      } else {
        // 纯拼音：取全部盘点记录的姓名，计算拼音匹配
        const allReviews = await this.prisma.talentReview.findMany({
          select: { id: true, name: true },
          where: { tabCategory: params.tabCategory },
        });
        const input = keyword.toLowerCase().replace(/\s/g, '');
        const matchedIds: number[] = [];
        for (const rev of allReviews) {
          if (!rev.name) continue;
          const fullPy = pinyin(rev.name, { toneType: 'none', type: 'array' })
            .join('')
            .toLowerCase();
          const firstPy = pinyin(rev.name, {
            pattern: 'first',
            toneType: 'none',
            type: 'array',
          })
            .join('')
            .toLowerCase();
          if (fullPy.includes(input) || firstPy.includes(input)) {
            matchedIds.push(rev.id);
          }
        }
        where.id = { in: matchedIds };
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.talentReview.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.talentReview.count({ where }),
    ]);
    return { records, total };
  }

  /**
   * 获取当前 tab 下实际存在的 reviewStatus 值列表（用于筛选下拉动态选项）
   */
  async getReviewStatusOptions(tabCategory: string) {
    const records = await this.prisma.talentReview.findMany({
      where: { tabCategory },
      select: { reviewStatus: true },
      distinct: ['reviewStatus'],
    });
    const statuses = records
      .map((r) => r.reviewStatus)
      .filter((s): s is string => Boolean(s));
    const hasNull = records.some((r) => r.reviewStatus === null);
    return { statuses, hasNull };
  }

  async createReview(data: any) {
    return this.prisma.talentReview.create({ data });
  }

  async updateReview(id: number, data: any) {
    return this.prisma.talentReview.update({ where: { id }, data });
  }

  async deleteReview(id: number) {
    return this.prisma.talentReview.delete({ where: { id } });
  }
}
