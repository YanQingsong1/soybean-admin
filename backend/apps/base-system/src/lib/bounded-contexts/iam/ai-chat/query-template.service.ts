import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

interface CreateTemplateDto {
  userId: string;
  name: string;
  description?: string;
  fields: string[];
  baseConditions?: any;
  tableName?: string;
}

@Injectable()
export class QueryTemplateService {
  private readonly logger = new Logger(QueryTemplateService.name);

  constructor(private prisma: PrismaService) {}

  async createTemplate(data: CreateTemplateDto) {
    try {
      return await this.prisma.queryTemplate.create({
        data: {
          userId: data.userId,
          name: data.name,
          description: data.description,
          fields: JSON.stringify(data.fields),
          baseConditions: data.baseConditions
            ? JSON.stringify(data.baseConditions)
            : undefined,
          tableName: data.tableName,
        },
      });
    } catch (error: any) {
      this.logger.error(`[Template] 创建模板失败: ${error.message}`);
      throw new Error(`创建模板失败: ${error.message}`);
    }
  }

  async getTemplates(userId: string) {
    return this.prisma.queryTemplate.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getTemplateById(id: number) {
    return this.prisma.queryTemplate.findUnique({ where: { id } });
  }

  async updateTemplate(id: number, data: Partial<CreateTemplateDto>) {
    return this.prisma.queryTemplate.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        fields: data.fields ? JSON.stringify(data.fields) : undefined,
        baseConditions: data.baseConditions
          ? JSON.stringify(data.baseConditions)
          : undefined,
        tableName: data.tableName,
      },
    });
  }

  async deleteTemplate(id: number) {
    return this.prisma.queryTemplate.delete({ where: { id } });
  }
}