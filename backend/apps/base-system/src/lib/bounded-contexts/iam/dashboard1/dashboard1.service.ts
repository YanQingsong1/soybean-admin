import { Injectable } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ProvinceCenterService } from '../province/province-center.service';

@Injectable()
export class Dashboard1Service {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provinceCenterService: ProvinceCenterService,
  ) {}

  // ==================== 辅助方法 ====================

  /**
   * 根据 key + period + center + province 获取目标值和基础值
   */
  private async getSetting(
    key: string,
    period: string,
    province: string,
    center?: string,
  ) {
    const record = await this.prisma.indicatorSetting.findFirst({
      where: {
        key,
        period,
        province,
        center: center ?? null,
      },
    });
    return {
      target: record?.target ?? 0,
      basic: record?.basic ?? 0,
    };
  }

  private getColor(completion: number, basic: number, target: number) {
    if (completion >= target) return 'green';
    if (completion >= basic) return 'yellow';
    return 'red';
  }

  private calcCompletion(numerator: number, denominator: number) {
    return denominator > 0 ? (numerator / denominator) * 100 : 0;
  }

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

  // ==================== 省区指标 ====================
  async getProvinceIndicators(period: string, province: string = 'henan') {
    return {
      supervisorUndergraduate: {
        all: await this.calcSupervisorUndergraduateAll(period, province),
        network: await this.calcSupervisorUndergraduateNetwork(period, province),
        operation: await this.calcSupervisorUndergraduateOperation(period, province),
      },
      fourModernizations: {
        all: await this.calcFourModernAll(period, province),
        network: await this.calcFourModernNetwork(period, province),
        operation: await this.calcFourModernOperation(period, province),
      },
      teamLeaderCollege: await this.calcTeamLeaderCollege(period, province),
      reserveTeam: await this.calcReserveTeam(period, province),
    };
  }

  // ---------- 主管本科 ----------
  private async calcSupervisorUndergraduateAll(period: string, province: string) {
    const setting = await this.getSetting('province_supervisor_ug_all', period, province);
    const baseCondition: any = {
      province,
      OR: [
        { jobLevel: { in: ['M1', 'M2', 'M3'] } },
        { position: { contains: '城市片区经理' } },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcSupervisorUndergraduateNetwork(period: string, province: string) {
    const setting = await this.getSetting('province_supervisor_ug_network', period, province);
    const baseCondition: any = {
      AND: [
        { province },
        { firstLine: '网管线' },
        { NOT: { position: { contains: '高品质' } } },
        {
          OR: [
            { jobLevel: { in: ['M1', 'M2', 'M3'] } },
            { position: { contains: '城市片区经理' } },
          ],
        },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcSupervisorUndergraduateOperation(period: string, province: string) {
    const setting = await this.getSetting('province_supervisor_ug_operation', period, province);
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
    const baseCondition: any = {
      province,
      OR: positionList.map((pos) => ({ position: { contains: pos } })),
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  // ---------- 四化人才 ----------
  private async calcFourModernAll(period: string, province: string) {
    const setting = await this.getSetting('province_four_modern_all', period, province);
    const baseCondition: any = {
      province,
      OR: [
        { jobLevel: { contains: 'P' } },
        { jobLevel: { contains: 'T' } },
        { jobLevel: { contains: 'PG' } },
        { jobLevel: { contains: 'TG' } },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcFourModernNetwork(period: string, province: string) {
    const setting = await this.getSetting('province_four_modern_network', period, province);
    const baseCondition: any = {
      AND: [
        { province },
        { firstLine: '网管线' },
        { NOT: { position: { contains: '高品质' } } },
        {
          OR: [
            { jobLevel: { contains: 'P' } },
            { jobLevel: { contains: 'T' } },
            { jobLevel: { contains: 'PG' } },
            { jobLevel: { contains: 'TG' } },
          ],
        },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcFourModernOperation(period: string, province: string) {
    const setting = await this.getSetting('province_four_modern_operation', period, province);
    const baseCondition: any = {
      AND: [
        { province },
        { firstLine: '营运线' },
        {
          OR: [
            { jobLevel: { contains: 'P' } },
            { jobLevel: { contains: 'T' } },
            { jobLevel: { contains: 'PG' } },
            { jobLevel: { contains: 'TG' } },
          ],
        },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      numerator: ugCount,
      denominator: total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  // ---------- 组长大专占比（省区） ----------
  private async calcTeamLeaderCollege(period: string, province: string) {
    const setting = await this.getSetting('province_team_leader_college', period, province);
    const baseCondition: any = {
      province,
      position: { contains: '操作组长' },
    };
    const total = await this.prisma.employee.count({ where: baseCondition });

    const collegeCondition = {
      AND: [
        baseCondition,
        {
          NOT: {
            OR: [
              { educationTag: { contains: '民办大专' } },
              { educationTag: { contains: '高中' } },
              { educationTag: { contains: '初中' } },
              { educationTag: { contains: '中专' } },
            ],
          },
          educationTag: { not: null },
        },
      ],
    };
    const collegeCount = await this.prisma.employee.count({
      where: collegeCondition,
    });

    const ugCondition = {
      AND: [
        baseCondition,
        {
          NOT: {
            OR: [
              { educationTag: { contains: '大专' } },
              { educationTag: { contains: '高中' } },
              { educationTag: { contains: '初中' } },
              { educationTag: { contains: '民办' } },
              { educationTag: { contains: '中专' } },
            ],
          },
          educationTag: { not: null },
        },
      ],
    };
    const ugCount = await this.prisma.employee.count({ where: ugCondition });

    const otherCount = total - collegeCount;
    const completion = this.calcCompletion(collegeCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      collegeCount,
      ugCount,
      otherCount,
      total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  // ---------- 后备队（省区） ----------
  private async calcReserveTeam(period: string, province: string) {
    const setting = await this.getSetting('province_reserve_team', period, province);
    const employees = await this.prisma.employee.findMany({
      where: { province },
      select: { selectionTag: true },
    });
    let score = 0;
    let managerCount = 0;
    let supervisorCount = 0;
    for (const emp of employees) {
      if (!emp.selectionTag) continue;
      if (emp.selectionTag.includes('经理')) {
        score += 3;
        managerCount++;
      }
      if (emp.selectionTag.includes('主管')) {
        score += 1;
        supervisorCount++;
      }
    }
    return {
      completion: score,
      target: setting.target,
      basic: setting.basic,
      supervisors: supervisorCount,
      managers: managerCount,
      color: this.getColor(score, setting.basic, setting.target),
    };
  }

  // ==================== 中心指标 ====================
  async getCenterIndicators(period: string, province: string = 'henan') {
    // 从省区中心配置表动态获取中心列表，替代硬编码
    const centers = await this.provinceCenterService.getCentersByProvince(province);
    const result = [];
    for (const center of centers) {
      result.push({
        center,
        supervisorUndergraduate: await this.calcCenterSupervisorUG(period, province, center),
        teamLeaderCollege: await this.calcCenterTeamLeaderCollege(period, province, center),
        fourModernizations: await this.calcCenterFourModern(period, province, center),
        fourModernizationsOperation: await this.calcCenterFourModernOperation(period, province, center),
        reserveTeam: await this.calcCenterReserveTeam(period, province, center),
      });
    }
    return result;
  }

  private async calcCenterSupervisorUG(period: string, province: string, center: string) {
    const setting = await this.getSetting('center_supervisor_ug', period, province, center);
    const positionList = [
      '操作主管',
      '中心工艺工程主管',
      '中心运能调度主管',
      '中心质量监督控制主管',
      '中心工艺工程经理',
      '中心运能调度经理',
      '中心质量监督控制经理',
    ];
    const baseCondition: any = {
      province,
      center: { contains: center },
      OR: positionList.map((pos) => ({ position: { contains: pos } })),
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      ugCount,
      nonUgCount: total - ugCount,
      total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcCenterTeamLeaderCollege(period: string, province: string, center: string) {
    const setting = await this.getSetting('center_team_leader_college', period, province, center);
    const baseCondition: any = {
      province,
      center: { contains: center },
      position: { contains: '操作组长' },
    };
    const total = await this.prisma.employee.count({ where: baseCondition });

    const collegeCondition = {
      AND: [
        baseCondition,
        {
          NOT: {
            OR: [
              { educationTag: { contains: '民办大专' } },
              { educationTag: { contains: '高中' } },
              { educationTag: { contains: '初中' } },
              { educationTag: { contains: '中专' } },
            ],
          },
          educationTag: { not: null },
        },
      ],
    };
    const collegeCount = await this.prisma.employee.count({
      where: collegeCondition,
    });

    const ugCondition = {
      AND: [
        baseCondition,
        {
          NOT: {
            OR: [
              { educationTag: { contains: '大专' } },
              { educationTag: { contains: '高中' } },
              { educationTag: { contains: '初中' } },
              { educationTag: { contains: '民办' } },
              { educationTag: { contains: '中专' } },
            ],
          },
          educationTag: { not: null },
        },
      ],
    };
    const ugCount = await this.prisma.employee.count({ where: ugCondition });
    const otherCount = total - collegeCount;
    const completion = this.calcCompletion(collegeCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      collegeCount,
      ugCount,
      otherCount,
      total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcCenterFourModern(period: string, province: string, center: string) {
    const setting = await this.getSetting('center_four_modern', period, province, center);
    const baseCondition: any = {
      province,
      center: { contains: center },
      OR: [
        { jobLevel: { contains: 'P' } },
        { jobLevel: { contains: 'T' } },
        { jobLevel: { contains: 'PG' } },
        { jobLevel: { contains: 'TG' } },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      ugCount,
      nonUgCount: total - ugCount,
      total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcCenterFourModernOperation(period: string, province: string, center: string) {
    const setting = await this.getSetting('center_four_modern', period, province, center);
    const baseCondition: any = {
      AND: [
        { province },
        { center: { contains: center } },
        { firstLine: '营运线' },
        {
          OR: [
            { jobLevel: { contains: 'P' } },
            { jobLevel: { contains: 'T' } },
            { jobLevel: { contains: 'PG' } },
            { jobLevel: { contains: 'TG' } },
          ],
        },
      ],
    };
    const total = await this.prisma.employee.count({ where: baseCondition });
    const ugCount = await this.prisma.employee.count({
      where: { AND: [baseCondition, this.getEducationExcludeFilter()] },
    });
    const completion = this.calcCompletion(ugCount, total);
    return {
      completion,
      target: setting.target,
      basic: setting.basic,
      ugCount,
      nonUgCount: total - ugCount,
      total,
      color: this.getColor(completion, setting.basic, setting.target),
    };
  }

  private async calcCenterReserveTeam(period: string, province: string, center: string) {
    const setting = await this.getSetting('center_reserve_team', period, province, center);
    const employees = await this.prisma.employee.findMany({
      where: { province, center: { contains: center } },
      select: { selectionTag: true },
    });
    let managerCount = 0;
    let supervisorCount = 0;
    let groupLeaderPTCount = 0;
    for (const emp of employees) {
      if (!emp.selectionTag) continue;
      if (emp.selectionTag.includes('经理')) managerCount++;
      if (emp.selectionTag.includes('主管')) supervisorCount++;
      if (
        emp.selectionTag.includes('组长') ||
        emp.selectionTag.includes('P') ||
        emp.selectionTag.includes('T')
      ) {
        groupLeaderPTCount++;
      }
    }
    const score = managerCount * 3 + supervisorCount;
    return {
      completion: score,
      target: setting.target,
      basic: setting.basic,
      managers: managerCount,
      supervisors: supervisorCount,
      groupLeaderPT: groupLeaderPTCount,
      color: this.getColor(score, setting.basic, setting.target),
    };
  }
}
