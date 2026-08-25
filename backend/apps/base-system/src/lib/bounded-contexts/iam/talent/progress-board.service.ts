import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { Dashboard1Service } from '../dashboard1/dashboard1.service';
// [AI总结已注释] 以下导入用于 AI 提取候补人员功能，当前已停用（改用纯正则提取）
// import { CloudLlmClient } from '../ai-chat/llm/cloud-llm.client';
import { ProvinceCenterService } from '../province/province-center.service';

/** 模块与 tabCategory 的映射 */
const MODULE_TO_TAB: Record<string, string> = {
  supervisor_ug: '主管',
  operation_supervisor_ug: '主管',
  team_leader_college: '组长',
  four_modernizations: '四化人才',
  operation_four_modernizations: '四化人才',
  network_four_modernizations: '四化人才',
  center_four_modernizations: '四化人才',
};

/** 从自由文本解析出的日期结果 */
interface ExtractedDate {
  display: string;          // 展示用
  absolute?: Date | null;   // 能转成绝对日期时提供（用于"是否过期"判断）
}

@Injectable()
export class ProgressBoardService {
  private readonly logger = new Logger(ProgressBoardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard1Service: Dashboard1Service,
    // [AI总结已注释] 以下依赖用于 AI 提取候补人员功能，当前已停用（改用纯正则提取）
    // private readonly cloudLlmClient: CloudLlmClient,
    private readonly provinceCenterService: ProvinceCenterService,
  ) {}

  /**
   * 获取"所有主管本科"进度看板数据
   * @param period 时间段，如 '2025-Q3'
   * @param province 省区编码
   */
  async getSupervisorUG(period: string, province: string = 'henan') {
    // 1. 获取省区指标数据
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const allMetric = provinceData.supervisorUndergraduate.all;

    // 2. 计算省区汰换人数
    const provinceBasicElimination = this.calcElimination(
      allMetric.denominator,
      allMetric.basic,
      allMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      allMetric.denominator,
      allMetric.target,
      allMetric.numerator,
    );

    // 3. 获取评估统计（省区）
    const reviewStats = await this.getReviewStats(null, '主管', province);

    // 4. 直接从 talent_review 表计算各中心数据（中心列表动态获取）
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const { completion, qualifiedCount, totalCount } =
        await this.calcCenterSupervisorUGFromTalent(center, province);

      // 获取该中心的进度
      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'supervisor_ug',
          period,
          center,
          province,
        },
      });

      const basicElimination = this.calcElimination(totalCount, allMetric.basic, qualifiedCount);
      const targetElimination = this.calcElimination(totalCount, allMetric.target, qualifiedCount);

      centerResults.push({
        center,
        completion,
        qualifiedCount,
        totalCount,
        basic: allMetric.basic,
        target: allMetric.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    // 5. 获取省区的进度
    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'supervisor_ug',
        period,
        center: null,
        province,
      },
    });

    // 6. 省区本级行（仅省区直属人员，不含该省区各中心）
    const ugProvLevel = await this.calcProvinceLevelSupervisorUGFromTalent(province);
    const plBasicElimination = this.calcElimination(
      ugProvLevel.totalCount,
      allMetric.basic,
      ugProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      ugProvLevel.totalCount,
      allMetric.target,
      ugProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: ugProvLevel.completion,
      qualifiedCount: ugProvLevel.qualifiedCount,
      totalCount: ugProvLevel.totalCount,
      basic: allMetric.basic,
      target: allMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: allMetric.completion,
        qualifiedCount: allMetric.numerator,
        totalCount: allMetric.denominator,
        basic: allMetric.basic,
        target: allMetric.target,
        color: allMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 从 talent_review 表计算"省区本级"主管本科数据
   * 条件：province 匹配、center 不含该省区各中心、jobLevel 为 M1/M2/M3
   */
  private async calcProvinceLevelSupervisorUGFromTalent(province: string) {
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const excludeCentersFilter = centers.length > 0
      ? { NOT: { OR: centers.map((c) => ({ center: { contains: c } })) } }
      : {};

    const baseCondition: any = {
      AND: [
        { province },
        excludeCentersFilter,
        { jobLevel: { in: ['M1', 'M2', 'M3'] } },
      ],
    };

    const total = await this.prisma.talentReview.count({ where: baseCondition });
    const ugCount = await this.prisma.talentReview.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });

    const completion = total > 0 ? Math.round((ugCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: ugCount, totalCount: total };
  }

  /**
   * 从 talent_review 表直接计算中心主管本科数据
   * 条件：province 匹配、center 包含中心名、jobLevel 为 M1/M2/M3
   */
  private async calcCenterSupervisorUGFromTalent(center: string, province: string) {
    const baseCondition: any = {
      province,
      center: { contains: center },
      jobLevel: { in: ['M1', 'M2', 'M3'] },
    };

    const total = await this.prisma.talentReview.count({ where: baseCondition });
    const ugCount = await this.prisma.talentReview.count({
      where: {
        AND: [baseCondition, this.getEducationExcludeFilter()],
      },
    });

    const completion = total > 0 ? Math.round((ugCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: ugCount, totalCount: total };
  }

  /**
   * 学历达标过滤：排除民办、中专、高中、大专、初中
   */
  private getEducationExcludeFilter() {
    return {
      NOT: {
        OR: [
          { educationTag: { contains: '民办' } },
          { educationTag: { contains: '中专' } },
          { educationTag: { contains: '高中' } },
          { educationTag: { contains: '大专' } },
          { educationTag: { contains: '初中' } },
        ],
      },
      educationTag: { not: null },
    };
  }

  /**
   * "省区本级"筛选：排除该省区所有中心，保留省区直属人员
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

  /**
   * 该省区所有中心筛选
   */
  private async getProvinceCentersFilter(province: string) {
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    if (centers.length === 0) {
      return { province };
    }
    return {
      AND: [
        { province },
        { OR: centers.map((c) => ({ center: { contains: c } })) },
      ],
    };
  }

  /**
   * 调试中心数据统计
   */
  async debugCenterData(center: string, province: string = 'henan') {
    const baseCondition: any = {
      province,
      center: { contains: center },
      jobLevel: { in: ['M1', 'M2', 'M3'] },
    };

    const allRecords = await this.prisma.talentReview.findMany({
      where: baseCondition,
      select: {
        employeeId: true,
        name: true,
        center: true,
        jobLevel: true,
        educationTag: true,
        tabCategory: true,
      },
    });

    const ugRecords = await this.prisma.talentReview.findMany({
      where: {
        AND: [baseCondition, this.getEducationExcludeFilter()],
      },
      select: {
        employeeId: true,
        name: true,
        center: true,
        jobLevel: true,
        educationTag: true,
      },
    });

    return {
      center,
      totalCount: allRecords.length,
      ugCount: ugRecords.length,
      allRecords,
      ugRecords,
    };
  }

  /**
   * 调试：查询 employee 表中 distinct center 值及数量
   */
  async debugCenters(province: string = 'henan') {
    const all = await this.prisma.employee.findMany({
      where: { province },
      select: { center: true },
    });
    const map = new Map<string, number>();
    for (const e of all) {
      const key = e.center ?? 'NULL';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    const result = Array.from(map.entries())
      .map(([center, count]) => ({ center, count }))
      .sort((a, b) => b.count - a.count);
    return { total: all.length, centers: result };
  }

  /**
   * 获取"营运主管本科"进度看板数据
   */
  async getOperationSupervisorUG(period: string, province: string = 'henan') {
    // 1. 获取省区指标数据
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const operationMetric = provinceData.supervisorUndergraduate.operation;

    // 2. 获取中心指标数据
    const centerData = await this.dashboard1Service.getCenterIndicators(period, province);

    // 3. 计算省区汰换人数
    const provinceBasicElimination = this.calcElimination(
      operationMetric.denominator,
      operationMetric.basic,
      operationMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      operationMetric.denominator,
      operationMetric.target,
      operationMetric.numerator,
    );

    // 4. 获取评估统计（省区）
    const reviewStats = await this.getReviewStats(null, '主管', province);

    // 5. 获取各中心数据（动态获取中心列表）
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const centerMetric = centerData.find((c) => c.center === center);
      if (!centerMetric) {
        centerResults.push({
          center,
          completion: null,
          qualifiedCount: null,
          totalCount: null,
          basicElimination: null,
          targetElimination: null,
          progress: '',
        });
        continue;
      }

      const ug = centerMetric.supervisorUndergraduate;
      const basicElimination = this.calcElimination(ug.total, ug.basic, ug.ugCount);
      const targetElimination = this.calcElimination(ug.total, ug.target, ug.ugCount);

      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'operation_supervisor_ug',
          period,
          center,
          province,
        },
      });

      centerResults.push({
        center,
        completion: ug.completion,
        qualifiedCount: ug.ugCount,
        totalCount: ug.total,
        basic: ug.basic,
        target: ug.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    // 6. 获取省区的进度
    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'operation_supervisor_ug',
        period,
        center: null,
        province,
      },
    });

    // 7. 省区本级行
    const ugProvLevel = await this.calcProvinceLevelOperationSupervisorUG(province);
    const plBasicElimination = this.calcElimination(
      ugProvLevel.totalCount,
      operationMetric.basic,
      ugProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      ugProvLevel.totalCount,
      operationMetric.target,
      ugProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: ugProvLevel.completion,
      qualifiedCount: ugProvLevel.qualifiedCount,
      totalCount: ugProvLevel.totalCount,
      basic: operationMetric.basic,
      target: operationMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: operationMetric.completion,
        qualifiedCount: operationMetric.numerator,
        totalCount: operationMetric.denominator,
        basic: operationMetric.basic,
        target: operationMetric.target,
        color: operationMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 从 employee 表计算"省区本级"营运主管本科数据
   */
  private async calcProvinceLevelOperationSupervisorUG(province: string) {
    const positionList = [
      '操作主管',
      '中心工艺工程主管',
      '中心运能调度主管',
      '中心质量监督控制主管',
      '中心工艺工程经理',
      '中心运能调度经理',
      '中心质量监督控制经理',
      '运行管理主管',
    ];
    const provinceLevelFilter = await this.getProvinceLevelFilter(province);
    const baseCondition: any = {
      AND: [
        provinceLevelFilter,
        { OR: positionList.map((pos) => ({ position: { contains: pos } })) },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = total > 0 ? Math.round((ugCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: ugCount, totalCount: total };
  }

  /**
   * 获取"组长大专"进度看板数据
   */
  async getTeamLeaderCollege(period: string, province: string = 'henan') {
    // 1. 获取省区指标数据
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const provinceMetric = provinceData.teamLeaderCollege;

    // 2. 获取中心指标数据
    const centerData = await this.dashboard1Service.getCenterIndicators(period, province);

    // 3. 计算省区汰换人数
    const provinceBasicElimination = this.calcElimination(
      provinceMetric.total,
      provinceMetric.basic,
      provinceMetric.collegeCount,
    );
    const provinceTargetElimination = this.calcElimination(
      provinceMetric.total,
      provinceMetric.target,
      provinceMetric.collegeCount,
    );

    // 4. 获取评估统计
    const reviewStats = await this.getReviewStats(null, '组长', province);

    // 5. 获取各中心数据
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const centerMetric = centerData.find((c) => c.center === center);
      if (!centerMetric) {
        centerResults.push({
          center,
          completion: null,
          qualifiedCount: null,
          totalCount: null,
          basicElimination: null,
          targetElimination: null,
          progress: '',
        });
        continue;
      }

      const tlc = centerMetric.teamLeaderCollege;
      const basicElimination = this.calcElimination(tlc.total, tlc.basic, tlc.collegeCount);
      const targetElimination = this.calcElimination(tlc.total, tlc.target, tlc.collegeCount);

      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'team_leader_college',
          period,
          center,
          province,
        },
      });

      centerResults.push({
        center,
        completion: tlc.completion,
        qualifiedCount: tlc.collegeCount,
        totalCount: tlc.total,
        basic: tlc.basic,
        target: tlc.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    // 6. 获取省区的进度
    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'team_leader_college',
        period,
        center: null,
        province,
      },
    });

    // 7. 省区本级行
    const tlcProvLevel = await this.calcProvinceLevelTeamLeaderCollege(province);
    const plBasicElimination = this.calcElimination(
      tlcProvLevel.totalCount,
      provinceMetric.basic,
      tlcProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      tlcProvLevel.totalCount,
      provinceMetric.target,
      tlcProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: tlcProvLevel.completion,
      qualifiedCount: tlcProvLevel.qualifiedCount,
      totalCount: tlcProvLevel.totalCount,
      basic: provinceMetric.basic,
      target: provinceMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: provinceMetric.completion,
        qualifiedCount: provinceMetric.collegeCount,
        totalCount: provinceMetric.total,
        basic: provinceMetric.basic,
        target: provinceMetric.target,
        color: provinceMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 组长大专达标过滤
   */
  private getCollegeExcludeFilter() {
    return {
      NOT: {
        OR: [
          { educationTag: { contains: '民办大专' } },
          { educationTag: { contains: '高中' } },
          { educationTag: { contains: '初中' } },
          { educationTag: { contains: '中专' } },
        ],
      },
      educationTag: { not: null },
    };
  }

  /**
   * 从 employee 表计算"省区本级"组长大专数据
   */
  private async calcProvinceLevelTeamLeaderCollege(province: string) {
    const provinceLevelFilter = await this.getProvinceLevelFilter(province);
    const baseCondition: any = {
      AND: [
        provinceLevelFilter,
        { position: { contains: '操作组长' } },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const collegeCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getCollegeExcludeFilter()] },
    });
    const completion = total > 0 ? Math.round((collegeCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: collegeCount, totalCount: total };
  }

  /**
   * 获取"所有四化人才"进度看板数据
   */
  async getFourModernizations(period: string, province: string = 'henan') {
    // 1. 获取省区指标数据
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const allMetric = provinceData.fourModernizations.all;

    // 2. 获取中心指标数据
    const centerData = await this.dashboard1Service.getCenterIndicators(period, province);

    // 3. 计算省区汰换人数
    const provinceBasicElimination = this.calcElimination(
      allMetric.denominator,
      allMetric.basic,
      allMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      allMetric.denominator,
      allMetric.target,
      allMetric.numerator,
    );

    // 4. 获取评估统计
    const reviewStats = await this.getReviewStats(null, '四化人才', province);

    // 5. 获取各中心数据
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const centerMetric = centerData.find((c) => c.center === center);
      if (!centerMetric) {
        centerResults.push({
          center,
          completion: null,
          qualifiedCount: null,
          totalCount: null,
          basicElimination: null,
          targetElimination: null,
          progress: '',
        });
        continue;
      }

      const fm = centerMetric.fourModernizations;
      const basicElimination = this.calcElimination(fm.total, allMetric.basic, fm.ugCount);
      const targetElimination = this.calcElimination(fm.total, allMetric.target, fm.ugCount);

      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'four_modernizations',
          period,
          center,
          province,
        },
      });

      centerResults.push({
        center,
        completion: fm.completion,
        qualifiedCount: fm.ugCount,
        totalCount: fm.total,
        basic: allMetric.basic,
        target: allMetric.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    // 6. 获取省区的进度
    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'four_modernizations',
        period,
        center: null,
        province,
      },
    });

    // 7. 省区本级行
    const fmProvLevel = await this.calcProvinceLevelFourModernAll(province);
    const plBasicElimination = this.calcElimination(
      fmProvLevel.totalCount,
      allMetric.basic,
      fmProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      fmProvLevel.totalCount,
      allMetric.target,
      fmProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: fmProvLevel.completion,
      qualifiedCount: fmProvLevel.qualifiedCount,
      totalCount: fmProvLevel.totalCount,
      basic: allMetric.basic,
      target: allMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: allMetric.completion,
        qualifiedCount: allMetric.numerator,
        totalCount: allMetric.denominator,
        basic: allMetric.basic,
        target: allMetric.target,
        color: allMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 四化人才筛选（P/T/PG/TG）
   */
  private getFourModernJobLevelFilter() {
    return {
      OR: [
        { jobLevel: { contains: 'P' } },
        { jobLevel: { contains: 'T' } },
        { jobLevel: { contains: 'PG' } },
        { jobLevel: { contains: 'TG' } },
      ],
    };
  }

  /**
   * 从 employee 表计算"省区本级"所有四化人才数据
   */
  private async calcProvinceLevelFourModernAll(province: string) {
    const provinceLevelFilter = await this.getProvinceLevelFilter(province);
    const baseCondition: any = {
      AND: [provinceLevelFilter, this.getFourModernJobLevelFilter()],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = total > 0 ? Math.round((ugCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: ugCount, totalCount: total };
  }

  /**
   * 获取"营运四化人才"进度看板数据
   */
  async getOperationFourModernizations(period: string, province: string = 'henan') {
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const operationMetric = provinceData.fourModernizations.operation;
    const centerData = await this.dashboard1Service.getCenterIndicators(period, province);

    const provinceBasicElimination = this.calcElimination(
      operationMetric.denominator,
      operationMetric.basic,
      operationMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      operationMetric.denominator,
      operationMetric.target,
      operationMetric.numerator,
    );

    const reviewStats = await this.getReviewStats(null, '四化人才', province);

    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const centerMetric = centerData.find((c) => c.center === center);
      if (!centerMetric) {
        centerResults.push({
          center,
          completion: null,
          qualifiedCount: null,
          totalCount: null,
          basicElimination: null,
          targetElimination: null,
          progress: '',
        });
        continue;
      }

      const fm = centerMetric.fourModernizationsOperation;
      const basicElimination = this.calcElimination(fm.total, operationMetric.basic, fm.ugCount);
      const targetElimination = this.calcElimination(fm.total, operationMetric.target, fm.ugCount);

      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'operation_four_modernizations',
          period,
          center,
          province,
        },
      });

      centerResults.push({
        center,
        completion: fm.completion,
        qualifiedCount: fm.ugCount,
        totalCount: fm.total,
        basic: operationMetric.basic,
        target: operationMetric.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'operation_four_modernizations',
        period,
        center: null,
        province,
      },
    });

    const fmProvLevel = await this.calcProvinceLevelFourModernOperation(province);
    const plBasicElimination = this.calcElimination(
      fmProvLevel.totalCount,
      operationMetric.basic,
      fmProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      fmProvLevel.totalCount,
      operationMetric.target,
      fmProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: fmProvLevel.completion,
      qualifiedCount: fmProvLevel.qualifiedCount,
      totalCount: fmProvLevel.totalCount,
      basic: operationMetric.basic,
      target: operationMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: operationMetric.completion,
        qualifiedCount: operationMetric.numerator,
        totalCount: operationMetric.denominator,
        basic: operationMetric.basic,
        target: operationMetric.target,
        color: operationMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 从 employee 表计算"省区本级"营运四化人才数据
   */
  private async calcProvinceLevelFourModernOperation(province: string) {
    const provinceLevelFilter = await this.getProvinceLevelFilter(province);
    const baseCondition: any = {
      AND: [
        provinceLevelFilter,
        { firstLine: '营运线' },
        this.getFourModernJobLevelFilter(),
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = total > 0 ? Math.round((ugCount / total) * 10000) / 100 : 0;
    return { completion, qualifiedCount: ugCount, totalCount: total };
  }

  /**
   * 获取"网管四化人才"进度看板数据
   */
  async getNetworkFourModernizations(period: string, province: string = 'henan') {
    const provinceData = await this.dashboard1Service.getProvinceIndicators(period, province);
    const networkMetric = provinceData.fourModernizations.network;

    const provinceBasicElimination = this.calcElimination(
      networkMetric.denominator,
      networkMetric.basic,
      networkMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      networkMetric.denominator,
      networkMetric.target,
      networkMetric.numerator,
    );

    const reviewStats = await this.getReviewStats(null, '四化人才', province);

    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'network_four_modernizations',
        period,
        center: null,
        province,
      },
    });

    return {
      overview: {
        completion: networkMetric.completion,
        qualifiedCount: networkMetric.numerator,
        totalCount: networkMetric.denominator,
        basic: networkMetric.basic,
        target: networkMetric.target,
        color: networkMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: [],
    };
  }

  /**
   * 获取"中心四化人才"进度看板数据
   */
  async getCenterFourModernizations(period: string, province: string = 'henan') {
    const centerData = await this.dashboard1Service.getCenterIndicators(period, province);

    const totalCount = centerData.reduce(
      (sum, c) => sum + (c.fourModernizations?.total || 0),
      0,
    );
    const ugCount = centerData.reduce(
      (sum, c) => sum + (c.fourModernizations?.ugCount || 0),
      0,
    );
    const completion = totalCount > 0 ? Math.round((ugCount / totalCount) * 10000) / 100 : 0;

    const setting = await this.prisma.indicatorSetting.findFirst({
      where: { key: 'province_four_modern_all', period, center: null, province },
    });
    const basic = setting?.basic ?? 0;
    const target = setting?.target ?? 0;

    const centerMetric = {
      completion,
      target,
      basic,
      numerator: ugCount,
      denominator: totalCount,
      color: completion >= target ? 'green' : completion >= basic ? 'yellow' : 'red',
    };

    const provinceBasicElimination = this.calcElimination(
      centerMetric.denominator,
      centerMetric.basic,
      centerMetric.numerator,
    );
    const provinceTargetElimination = this.calcElimination(
      centerMetric.denominator,
      centerMetric.target,
      centerMetric.numerator,
    );

    const reviewStats = await this.getReviewStats(null, '四化人才', province);

    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerResults = [];

    for (const center of centers) {
      const centerMetricItem = centerData.find((c) => c.center === center);
      if (!centerMetricItem) {
        centerResults.push({
          center,
          completion: null,
          qualifiedCount: null,
          totalCount: null,
          basicElimination: null,
          targetElimination: null,
          progress: '',
        });
        continue;
      }

      const fm = centerMetricItem.fourModernizations;
      const basicElimination = this.calcElimination(fm.total, fm.basic, fm.ugCount);
      const targetElimination = this.calcElimination(fm.total, fm.target, fm.ugCount);

      const progressRecord = await this.prisma.progressBoard.findFirst({
        where: {
          module: 'center_four_modernizations',
          period,
          center,
          province,
        },
      });

      centerResults.push({
        center,
        completion: fm.completion,
        qualifiedCount: fm.ugCount,
        totalCount: fm.total,
        basic: fm.basic,
        target: fm.target,
        basicElimination,
        targetElimination,
        progress: progressRecord?.progress || '',
      });
    }

    const provinceProgress = await this.prisma.progressBoard.findFirst({
      where: {
        module: 'center_four_modernizations',
        period,
        center: null,
        province,
      },
    });

    const fmProvLevel = await this.calcProvinceLevelFourModernAll(province);
    const plBasicElimination = this.calcElimination(
      fmProvLevel.totalCount,
      centerMetric.basic,
      fmProvLevel.qualifiedCount,
    );
    const plTargetElimination = this.calcElimination(
      fmProvLevel.totalCount,
      centerMetric.target,
      fmProvLevel.qualifiedCount,
    );
    const provinceRow = {
      center: '省区',
      completion: fmProvLevel.completion,
      qualifiedCount: fmProvLevel.qualifiedCount,
      totalCount: fmProvLevel.totalCount,
      basic: centerMetric.basic,
      target: centerMetric.target,
      basicElimination: plBasicElimination,
      targetElimination: plTargetElimination,
      progress: provinceProgress?.progress || '',
    };

    return {
      overview: {
        completion: centerMetric.completion,
        qualifiedCount: centerMetric.numerator,
        totalCount: centerMetric.denominator,
        basic: centerMetric.basic,
        target: centerMetric.target,
        color: centerMetric.color,
        basicElimination: provinceBasicElimination,
        targetElimination: provinceTargetElimination,
        reviewStats,
        progress: provinceProgress?.progress || '',
      },
      centers: centerResults,
      provinceRow,
    };
  }

  /**
   * 计算汰换人数
   */
  private calcElimination(total: number, rate: number, ugCount: number): number {
    if (total === 0 || rate === 0) return 0;
    const targetCount = Math.ceil((total * rate) / 100);
    return targetCount - ugCount;
  }

  /**
   * 获取评估统计（按 province 过滤）
   */
  private async getReviewStats(center: string | null, tabCategory: string, province: string) {
    const where: any = { tabCategory, province };
    if (center) {
      where.center = { contains: center };
    }

    const [recommend, inspect, eliminate] = await Promise.all([
      this.prisma.talentReview.count({
        where: { ...where, reviewStatus: '推荐选拔' },
      }),
      this.prisma.talentReview.count({
        where: { ...where, reviewStatus: '考察中' },
      }),
      this.prisma.talentReview.count({
        where: { ...where, reviewStatus: '汰换中' },
      }),
    ]);

    return { recommend, inspect, eliminate };
  }

  /**
   * 保存进度数据（带 province）
   */
  async saveProgress(params: {
    module: string;
    period: string;
    center: string | null;
    progress: string;
    province?: string;
  }) {
    const { module, period, center, progress } = params;
    const province = params.province || 'henan';

    const existing = await this.prisma.progressBoard.findFirst({
      where: { module, period, center: center ?? null, province },
    });

    if (existing) {
      return this.prisma.progressBoard.update({
        where: { id: existing.id },
        data: { progress },
      });
    }

    return this.prisma.progressBoard.create({
      data: { module, period, center: center ?? null, progress, province },
    });
  }

  /**
   * 按中心批量保存AI总结（带 province）
   */
  async saveProgressBatch(params: {
    module: string;
    period: string;
    summaryText: string;
    province?: string;
  }): Promise<{ saved: Array<{ center: string | null; progress: string }> }> {
    const { module, period, summaryText } = params;
    const province = params.province || 'henan';

    // 动态获取该省区的中心列表，构造中心名映射
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerMap: Array<{ pattern: RegExp; center: string | null }> = centers.map((c) => ({
      pattern: new RegExp(`${c}(转运)?中心?`),
      center: c,
    }));
    centerMap.push({ pattern: /省区|省/, center: null });

    const sections: Array<{ center: string | null; content: string }> = [];
    const lines = (summaryText ?? '').split(/\r?\n/);
    let currentCenter: string | null = null;
    let currentLines: string[] = [];
    let headerMatched = false;

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const headerMatch = line.match(/^【([^】]+)】\s*$/);
      if (headerMatch) {
        if (headerMatched || currentLines.length > 0) {
          sections.push({
            center: currentCenter,
            content: currentLines.join('\n').replace(/^\n+|\n+$/g, ''),
          });
        }
        const label = headerMatch[1];
        let mapped: string | null | undefined;
        for (const { pattern, center } of centerMap) {
          if (pattern.test(label)) {
            mapped = center;
            break;
          }
        }
        currentCenter = mapped ?? null;
        currentLines = [];
        headerMatched = true;
      } else {
        currentLines.push(line);
      }
    }
    if (headerMatched || currentLines.length > 0) {
      sections.push({
        center: currentCenter,
        content: currentLines.join('\n').replace(/^\n+|\n+$/g, ''),
      });
    }

    const merged = new Map<string | null, string[]>();
    for (const sec of sections) {
      if (!sec.content) continue;
      const key = sec.center ?? '__PROVINCE__';
      const arr = merged.get(key) ?? [];
      arr.push(sec.content);
      merged.set(key, arr);
    }

    const saved: Array<{ center: string | null; progress: string }> = [];

    for (const [key, parts] of merged.entries()) {
      const center = key === '__PROVINCE__' ? null : (key as string);
      const progress = parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!progress) continue;

      const existing = await this.prisma.progressBoard.findFirst({
        where: { module, period, center: center ?? null, province },
      });
      if (existing) {
        await this.prisma.progressBoard.update({
          where: { id: existing.id },
          data: { progress },
        });
      } else {
        await this.prisma.progressBoard.create({
          data: { module, period, center: center ?? null, progress, province },
        });
      }
      saved.push({ center, progress });
    }

    return { saved };
  }

  // ========================================================================
  // 进度列表自动化生成
  // ========================================================================

  /**
   * 【主入口】按模块自动生成进度文本（带 province）
   */
  async generateModuleProgress(module: string, period: string, province: string = 'henan'): Promise<{
    items: Array<{ center: string | null; centerLabel: string; progress: string }>;
  }> {
    const tabCategory = MODULE_TO_TAB[module];
    if (!tabCategory) {
      return { items: [] };
    }

    // 1. 按模块构造过滤条件
    const moduleFilter = await this.buildModuleTalentFilter(module, province);

    // 2. 从 talent_review 拉取符合条件且评估字段非空的记录
    const records = await this.prisma.talentReview.findMany({
      where: {
        AND: [
          { tabCategory },
          { province },
          { reviewStatus: { not: null } },
          moduleFilter,
        ],
      },
      select: {
        name: true,
        center: true,
        reviewStatus: true,
        expectedDate: true,
        remarks: true,
        position: true,
        jobLevel: true,
      },
    });

    // 3. 按中心分组（动态获取中心列表）
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const centerBuckets = new Map<string | null, typeof records>();
    for (const r of records) {
      const key = this.resolveTalentCenterKey(r.center, centers);
      const arr = centerBuckets.get(key) ?? [];
      arr.push(r as any);
      centerBuckets.set(key, arr);
    }

    // 4. 收集所有中心的记录，使用纯正则提取候补人员（已停用AI提取）
    // [AI总结已注释] 原实现：批量调用 AI 提取候补人员
    // const allRecords: Array<{ idx: number; name: string; remarks: string | null; reviewStatus: string | null }> = [];
    // for (const [key, bucket] of centerBuckets) {
    //   for (const r of bucket as any[]) {
    //     allRecords.push({
    //       idx: allRecords.length,
    //       name: r.name,
    //       remarks: r.remarks,
    //       reviewStatus: r.reviewStatus,
    //     });
    //   }
    // }
    // const backupMap = await this.extractBackupPersonsByAI(allRecords);

    // 重构后：纯正则方式提取候补人员，无需AI调用
    const backupMap = new Map<string, string>();
    for (const [, bucket] of centerBuckets) {
      for (const r of bucket as any[]) {
        const s = (r.reviewStatus ?? '').trim();
        const needBackup = this.statusContains(s, ['汰换', '离职', '通过选拔', '后备队']);
        if (needBackup) {
          const key = `${r.name}|${r.remarks ?? ''}`;
          const backup = this.extractBackupPerson(r.remarks);
          backupMap.set(key, backup);
        }
      }
    }

    // 5. 对每个中心（含省区）生成进度文本
    const items: Array<{ center: string | null; centerLabel: string; progress: string }> = [];

    // 中心顺序：省区在前，然后按配置顺序
    const orderedKeys: Array<string | null> = [null, ...centers];

    for (const key of orderedKeys) {
      const bucket = centerBuckets.get(key) ?? [];
      if (bucket.length === 0) {
        items.push({
          center: key,
          centerLabel: key === null ? '省区' : `${key}中心`,
          progress: '',
        });
        continue;
      }
      const progress = await this.renderProgressForRecords(bucket as any[], backupMap);
      items.push({
        center: key,
        centerLabel: key === null ? '省区' : `${key}中心`,
        progress,
      });
    }

    return { items };
  }

  /** 根据模块名构造 talent 过滤条件 */
  private async buildModuleTalentFilter(module: string, province: string): Promise<any> {
    switch (module) {
      case 'supervisor_ug':
        return { jobLevel: { in: ['M1', 'M2', 'M3'] } };
      case 'operation_supervisor_ug':
        return {
          OR: [
            { position: { contains: '操作主管' } },
            { position: { contains: '中心工艺工程主管' } },
            { position: { contains: '中心运能调度主管' } },
            { position: { contains: '中心质量监督控制主管' } },
            { position: { contains: '中心工艺工程经理' } },
            { position: { contains: '中心运能调度经理' } },
            { position: { contains: '中心质量监督控制经理' } },
            { position: { contains: '运行管理主管' } },
          ],
        };
      case 'team_leader_college':
        return { position: { contains: '操作组长' } };
      case 'four_modernizations':
        return this.getFourModernJobLevelFilter();
      case 'operation_four_modernizations':
        return {
          AND: [{ firstLine: '营运线' }, this.getFourModernJobLevelFilter()],
        };
      case 'network_four_modernizations':
        return {
          AND: [{ firstLine: { contains: '网管' } }, this.getFourModernJobLevelFilter()],
        };
      case 'center_four_modernizations':
        // 该省区所有中心 + 四化职级
        return {
          AND: [await this.getProvinceCentersFilter(province), this.getFourModernJobLevelFilter()],
        };
      default:
        return {};
    }
  }

  /** 把 talent_review.center 字段解析为中心 key 或 省区(null) */
  private resolveTalentCenterKey(centerField: string | null, centers: string[]): string | null {
    if (!centerField) return null;
    for (const c of centers) {
      if (centerField.includes(c)) return c;
    }
    return null;
  }

  // ----------------------------------------------------------------------
  // 单中心多条记录 -> 进度文本
  // ----------------------------------------------------------------------
  private async renderProgressForRecords(
    records: Array<{
      name: string;
      reviewStatus: string | null;
      expectedDate: Date | null;
      remarks: string | null;
    }>,
    backupMap: Map<string, string>,
  ): Promise<string> {
    const promotionList: string[] = [];
    const recommendList: string[] = [];
    const inspectList: string[] = [];
    const eliminateList: string[] = [];
    const resignList: string[] = [];

    const now = new Date();

    for (const r of records) {
      const status = (r.reviewStatus ?? '').trim();
      if (!status) continue;

      const backupKey = `${r.name}|${r.remarks ?? ''}`;
      const backup = backupMap.get(backupKey) ?? '';

      if (this.statusContains(status, ['通过选拔', '后备队'])) {
        const info = this.extractPromotionInfo(r, now, backup);
        if (info) promotionList.push(info);
      }

      if (this.statusContains(status, ['推荐选拔'])) {
        recommendList.push(r.name);
      }

      if (this.statusContains(status, ['考察中'])) {
        inspectList.push(r.name);
      }

      if (this.statusContains(status, ['汰换'])) {
        const date = this.pickDisplayDate(r.expectedDate, r.remarks);
        let line = r.name;
        if (date) line += `(${date}`;
        if (backup) line += date ? `，候补：${backup})` : `(候补：${backup})`;
        else if (date) line += ')';
        eliminateList.push(line);
      }

      if (this.statusContains(status, ['离职'])) {
        const date = this.pickDisplayDate(r.expectedDate, r.remarks);
        let line = r.name;
        if (date) line += `(${date}`;
        if (backup) line += date ? `，候补：${backup})` : `(候补：${backup})`;
        else if (date) line += ')';
        resignList.push(line);
      }
    }

    const lines: string[] = [];
    if (promotionList.length) lines.push(`晋升：${promotionList.join('，')}`);
    if (recommendList.length) lines.push(`推荐选拔：${recommendList.join('，')}`);
    if (inspectList.length) lines.push(`考察中：${inspectList.join('，')}`);
    if (eliminateList.length) lines.push(`汰换：${eliminateList.join('，')}`);
    if (resignList.length) lines.push(`离职：${resignList.join('，')}`);

    return lines.join('\n');
  }

  private statusContains(status: string, keywords: string[]): boolean {
    return keywords.some((k) => status.includes(k));
  }

  private extractPromotionInfo(
    r: { expectedDate: Date | null; remarks: string | null; name: string },
    now: Date,
    backup: string,
  ): string | null {
    const remarks = r.remarks ?? '';

    let rawDate = r.expectedDate;
    let dateText = '';

    const remarkPromotionDate = this.extractDateFromText(remarks, true);
    if (remarkPromotionDate) {
      dateText = remarkPromotionDate.display;
      if (remarkPromotionDate.absolute) rawDate = remarkPromotionDate.absolute;
    } else if (rawDate) {
      dateText = this.formatDateObject(rawDate);
    }

    const hasPromotionKeyword = /晋升|提任|提拔|升任|升值/.test(remarks);
    const hasAnyDate = !!rawDate || !!dateText;

    if (!hasPromotionKeyword && !hasAnyDate) {
      return null;
    }

    if (rawDate && rawDate < this.stripTime(now)) {
      return null;
    }

    const backupPerson = backup;
    let line = r.name;
    if (dateText) line += `(${dateText}`;
    if (backupPerson) line += dateText ? `，候补：${backupPerson})` : `(候补：${backupPerson})`;
    else if (dateText) line += ')';
    return line;
  }

  private stripTime(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  private pickDisplayDate(expectedDate: Date | null, remarks: string | null): string {
    const parsed = this.extractDateFromText(remarks ?? '', false);
    if (parsed) return parsed.display;
    if (expectedDate) return this.formatDateObject(expectedDate);
    return '';
  }

  private formatDateObject(d: Date): string {
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${m}-${day}`;
  }

  private extractDateFromText(text: string, preferPromotion: boolean): ExtractedDate | null {
    if (!text) return null;

    let scope = text;
    if (preferPromotion) {
      const m = text.match(/(?:晋升|提任|提拔|升任)[^，。；;\n]{0,40}/);
      if (m) scope = m[0];
    }

    const qMatch =
      scope.match(/Q([1-4])/i) ||
      scope.match(/第?([一二三四1-4])季度/);
    if (qMatch) {
      let qn: string;
      const g = qMatch[1];
      if (g === '一' || g === '1') qn = '1';
      else if (g === '二' || g === '2') qn = '2';
      else if (g === '三' || g === '3') qn = '3';
      else qn = '4';
      return { display: `Q${qn}` };
    }

    const fullMatch = scope.match(/(\d{2,4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (fullMatch) {
      const yStr = fullMatch[1];
      const m = Number(fullMatch[2]);
      const d = Number(fullMatch[3]);
      const year = yStr.length === 2 ? 2000 + Number(yStr) : Number(yStr);
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const abs = new Date(year, m - 1, d);
      return { display: `${mm}-${dd}`, absolute: isNaN(abs.getTime()) ? null : abs };
    }

    const cnFull = scope.match(/(\d{1,2})月(\d{1,2})[日号]/);
    if (cnFull) {
      const m = Number(cnFull[1]);
      const d = Number(cnFull[2]);
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const year = new Date().getFullYear();
      const abs = new Date(year, m - 1, d);
      return { display: `${mm}-${dd}`, absolute: isNaN(abs.getTime()) ? null : abs };
    }

    const cnMonth = scope.match(/(\d{1,2})月(?![日号\d])/);
    if (cnMonth) {
      const m = Number(cnMonth[1]);
      const mm = String(m).padStart(2, '0');
      const year = new Date().getFullYear();
      const abs = new Date(year, m - 1, 28);
      return { display: `${mm}月`, absolute: isNaN(abs.getTime()) ? null : abs };
    }

    return null;
  }

  // ----------------------------------------------------------------------
  // [AI总结已注释] AI 批量提取候补人员（已停用，改用纯正则 extractBackupPerson）
  // ----------------------------------------------------------------------
  /*
  private async extractBackupPersonsByAI(
    records: Array<{ idx: number; name: string; remarks: string | null; reviewStatus: string | null }>,
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();

    const needBackup = records.filter((r) => {
      const s = (r.reviewStatus ?? '').trim();
      return this.statusContains(s, ['汰换', '离职', '通过选拔', '后备队']);
    });

    if (needBackup.length === 0) {
      return result;
    }

    try {
      const MAX_BATCH = 30;
      const items = needBackup.slice(0, MAX_BATCH).map((r) => ({
        idx: r.idx,
        name: r.name,
        remarks: r.remarks ?? '',
      }));

      if (items.length === 0) return result;

      const systemPrompt = '你是人力资源数据解析助手。从以下备注文本中提取姓名。如果没有候补人员则返回空字符串。仅返回JSON。';
      const userPrompt = `从备注中提取候补/接替人员姓名，返回JSON：{"results":[{"idx":0,"name":"张三","backup":"李四"}]}\n无候补则backup为空字符串。\n\n` +
        items.map((it) => `[${it.idx}] ${it.name}: ${it.remarks}`).join('\n');

      const messages: any[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ];

      const sfConfig = this.cloudLlmClient.getProviderConfig('siliconflow');
      const sfModel = sfConfig?.defaultModel || 'Qwen/Qwen3.5-4B';
      const modelName = `siliconflow:${sfModel}`;

      const AI_TIMEOUT_MS = 30_000;
      const streamPromise = this.cloudLlmClient.chat(
        messages,
        undefined,
        true,
        modelName,
        { temperature: 0 },
      );

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`AI 调用超时（${AI_TIMEOUT_MS}ms）`)), AI_TIMEOUT_MS),
      );

      const stream = await Promise.race([streamPromise, timeoutPromise]);

      let content = '';
      for await (const chunk of stream as AsyncIterable<any>) {
        if (chunk.content) content += chunk.content;
        if (chunk.isDone) break;
      }

      let jsonStr = content.trim();
      const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
      if (fenceMatch) jsonStr = fenceMatch[1].trim();

      const parsed = JSON.parse(jsonStr);
      const results: Array<{ idx: number; name: string; backup: string }> = parsed.results || [];

      for (const item of results) {
        const original = needBackup.find((r) => r.idx === item.idx);
        if (original) {
          const key = `${original.name}|${original.remarks ?? ''}`;
          const backup = (item.backup ?? '').trim();
          result.set(key, backup);
        }
      }

      this.logger.debug(`[extractBackupPersonsByAI] AI提取完成，共 ${results.length} 条，命中 ${result.size} 条`);
    } catch (err: any) {
      this.logger.warn(`[extractBackupPersonsByAI] AI提取候补失败，降级到正则: ${err.message}`);
      for (const r of needBackup) {
        const key = `${r.name}|${r.remarks ?? ''}`;
        const backup = this.extractBackupPerson(r.remarks);
        result.set(key, backup);
      }
    }

    return result;
  }
  */

  private extractBackupPerson(remarks: string | null): string {
    if (!remarks) return '';
    const regex =
      /(?:候补(?:人员)?|接替(?:人)?|接班人?|补位(?:人员)?|替代人?)[：:]\s*([^，。；;\n\r]+)/;
    const m = remarks.match(regex);
    if (!m) return '';
    let raw = m[1].trim();
    const names = raw
      .split(/[，,、;；\s]+/)
      .map((s) => s.trim())
      .filter((s) => s && /^[\u4e00-\u9fa5·]{2,6}$/.test(s));
    return names.join('，');
  }
}
