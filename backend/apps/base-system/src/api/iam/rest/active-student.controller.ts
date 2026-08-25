import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as xlsx from 'xlsx';

import {
  ImportActiveStudentCommand,
  ImportActiveStudentRow,
} from '@app/base-system/lib/bounded-contexts/iam/active-student/commands/import-active-student.command';
import {
  ImportActiveStudentHandler
} from '@app/base-system/lib/bounded-contexts/iam/active-student/commands/import-active-student.handler';
import {
  ActiveStudentReadModel,
  ActiveStudentProperties,
} from '@app/base-system/lib/bounded-contexts/iam/active-student/domain/active-student.read.model';
import { PageActiveStudentsQuery } from '@app/base-system/lib/bounded-contexts/iam/active-student/queries/page-active-students.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { PageActiveStudentsDto } from '../dto/page-active-students.dto';

@ApiTags('新锐生在职表')
@Controller('active-student')
export class ActiveStudentController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    private readonly prisma: PrismaService,
    private readonly importHandler: ImportActiveStudentHandler, // 用于调用统计方法
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询新锐生在职信息' })
  @ApiResponseDoc({ type: ActiveStudentReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageActiveStudentsDto,
  ): Promise<ApiRes<PaginationResult<ActiveStudentProperties>>> {
    const query = new PageActiveStudentsQuery({
      current: queryDto.current,
      size: queryDto.size,
      name: queryDto.name,
      center: queryDto.center,
      selectionTag: queryDto.selectionTag,
      entryDateStart: queryDto.entryDateStart,
      entryDateEnd: queryDto.entryDateEnd,
    });
    const result = await this.queryBus.execute<
      PageActiveStudentsQuery,
      PaginationResult<ActiveStudentProperties>
    >(query);
    return ApiRes.success(result);
  }

  // 同步接口
  @Post('sync')
  @ApiOperation({ summary: '从 Employee 表同步新锐生/实习生到在职表' })
  async syncFromEmployee() {
    try {
      // 1. 查询 Employee 中岗位包含“新锐生”或“实习生”的员工（在职表）
      const employees = await this.prisma.employee.findMany({
        where: {
          OR: [
            { position: { contains: '新锐生' } },
            { position: { contains: '实习生' } },
          ],
        },
      });
      const matchedIds = employees.map((e) => e.employeeId);

      // 2. 逐条处理匹配的员工：在职表有则更新，没有则新增
      let syncCount = 0;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (const emp of employees) {
        const existing = await this.prisma.activeStudent.findUnique({
          where: { employeeId: emp.employeeId },
        });

        const data = {
          employeeId: emp.employeeId,
          name: emp.name,
          gender: emp.gender,
          entryDate: emp.entryDate,
          center: emp.center,
          selectionTag: emp.selectionTag || null,
          position: emp.position || null,
          latestRecordDate: today, // 设置最新记录日期为今天
        };

        if (existing) {
          await this.prisma.activeStudent.update({
            where: { id: existing.id },
            data,
          });
        } else {
          await this.prisma.activeStudent.create({ data });
        }
        syncCount++;
      }

      // 3. 在职表没有但新锐生在职表有数据 → 删除对应的数据
      const toRemove = await this.prisma.activeStudent.findMany({
        where: { employeeId: { notIn: matchedIds } },
        select: { employeeId: true },
      });
      const removeIds = toRemove.map((r) => r.employeeId);
      if (removeIds.length > 0) {
        await this.prisma.activeStudent.deleteMany({
          where: { employeeId: { in: removeIds } },
        });
      }

      // 4. 更新在职人数统计表
      await this.importHandler.recalculateAll();

      return ApiRes.success({
        synced: syncCount,
        removed: removeIds.length,
      });
    } catch (error) {
      return ApiRes.error(500, `同步失败：${error.message}`);
    }
  }

  @Get('count')
  @ApiOperation({ summary: '获取各中心新锐生在职人数统计' })
  async getCount(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const where: any = {};
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate);
    }

    const records = await this.prisma.activeStudentCount.findMany({
      where,
      orderBy: { date: 'asc' },
    });

    // 规范化结构：每个日期有多行（每中心一行），按日期聚合回宽表格式
    const dateMap = new Map<string, Record<string, number>>();
    for (const r of records) {
      const dateStr = r.date.toISOString().slice(0, 10);
      if (!dateMap.has(dateStr)) dateMap.set(dateStr, {});
      dateMap.get(dateStr)![r.center] = r.count;
    }

    const centerKeys = ['郑州', '漯河', '商丘', '新乡', '全部'];
    const result = Array.from(dateMap.entries()).map(([date, m]) => {
      const row: Record<string, any> = { date };
      for (const k of centerKeys) row[k] = m[k] ?? 0;
      return row;
    });

    return ApiRes.success(result);
  }
}

