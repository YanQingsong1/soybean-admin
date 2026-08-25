import { Injectable } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

@Injectable()
export class ProvinceCenterService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 根据省区编码获取省区名称（如 henan → 河南省区）
   */
  async getProvinceName(province: string): Promise<string> {
    const record = await this.prisma.sysProvince.findUnique({
      where: { code: province },
      select: { name: true },
    });
    return record?.name ?? `${province}省区`;
  }

  /**
   * 获取指定省区下所有启用的中心列表（按 sortOrder 排序）
   * 替代硬编码的 ['郑州','漯河','新乡','商丘']
   */
  async getCentersByProvince(province: string): Promise<string[]> {
    const records = await this.prisma.sysProvinceCenter.findMany({
      where: { province, status: 'ENABLED' },
      orderBy: { sortOrder: 'asc' },
      select: { center: true },
    });
    return records.map((r) => r.center);
  }

  /**
   * 获取指定省区下所有启用的中心完整记录（含 centerCode/sortOrder）
   */
  async getCenterRecordsByProvince(province: string) {
    return this.prisma.sysProvinceCenter.findMany({
      where: { province, status: 'ENABLED' },
      orderBy: { sortOrder: 'asc' },
    });
  }

  /**
   * 构造"省区本级"筛选条件：排除当前省区所有中心
   * 替代原来排除河南4中心的逻辑
   */
  getProvinceLevelFilter(province: string) {
    return {
      NOT: {
        province,
      },
    };
  }

  /**
   * 构造"省区全部中心"筛选条件：仅包含当前省区的中心
   */
  async getCentersFilter(province: string) {
    const centers = await this.getCentersByProvince(province);
    if (centers.length === 0) {
      // 无中心配置时，退化为按 province 字段过滤
      return { province };
    }
    return {
      AND: [
        { province },
        { OR: centers.map((c) => ({ center: { contains: c } })) },
      ],
    };
  }
}
