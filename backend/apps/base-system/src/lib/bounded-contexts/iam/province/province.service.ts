import { Injectable } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

@Injectable()
export class ProvinceService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== 省区管理 ====================

  async listProvinces() {
    return this.prisma.sysProvince.findMany({
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createProvince(data: {
    id: string;
    code: string;
    name: string;
    description?: string;
    sortOrder?: number;
    createdBy: string;
  }) {
    return this.prisma.sysProvince.create({
      data: {
        id: data.id,
        code: data.code,
        name: data.name,
        description: data.description || null,
        sortOrder: data.sortOrder ?? 0,
        createdBy: data.createdBy,
      },
    });
  }

  async updateProvince(
    id: string,
    data: {
      name?: string;
      description?: string;
      sortOrder?: number;
      status?: any;
    },
  ) {
    return this.prisma.sysProvince.update({
      where: { id },
      data,
    });
  }

  async deleteProvince(id: string) {
    return this.prisma.sysProvince.delete({ where: { id } });
  }

  // ==================== 省区-中心映射管理 ====================

  async listCenters(province?: string) {
    const where = province ? { province } : {};
    return this.prisma.sysProvinceCenter.findMany({
      where,
      orderBy: [{ province: 'asc' }, { sortOrder: 'asc' }],
    });
  }

  async createCenter(data: {
    province: string;
    center: string;
    centerCode?: string;
    sortOrder?: number;
  }) {
    return this.prisma.sysProvinceCenter.create({
      data: {
        province: data.province,
        center: data.center,
        centerCode: data.centerCode || null,
        sortOrder: data.sortOrder ?? 0,
      },
    });
  }

  async updateCenter(
    id: number,
    data: {
      center?: string;
      centerCode?: string;
      sortOrder?: number;
      status?: any;
    },
  ) {
    return this.prisma.sysProvinceCenter.update({
      where: { id },
      data,
    });
  }

  async deleteCenter(id: number) {
    return this.prisma.sysProvinceCenter.delete({ where: { id } });
  }
}
