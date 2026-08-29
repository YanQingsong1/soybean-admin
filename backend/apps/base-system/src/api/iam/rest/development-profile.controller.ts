import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  DevelopmentProfileReadModel,
  DevelopmentProfileProperties,
} from '@app/base-system/lib/bounded-contexts/iam/development-profile/domain/development-profile.read.model';
import { PageDevelopmentProfilesQuery } from '@app/base-system/lib/bounded-contexts/iam/development-profile/queries/page-development-profiles.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { PageDevelopmentProfilesDto } from '../dto/page-development-profiles.dto';

@ApiTags('新锐生发展档案')
@Controller('development-profile')
export class DevelopmentProfileController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询新锐生发展档案' })
  @ApiResponseDoc({ type: DevelopmentProfileReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageDevelopmentProfilesDto,
  ): Promise<ApiRes<PaginationResult<DevelopmentProfileProperties>>> {
    const query = new PageDevelopmentProfilesQuery({
      current: queryDto.current,
      size: queryDto.size,
      name: queryDto.name,
      center: queryDto.center,
      selectionTag: queryDto.selectionTag,
      trainingDirection: queryDto.trainingDirection,
      entryDateStart: queryDto.entryDateStart,
      entryDateEnd: queryDto.entryDateEnd,
    });
    const result = await this.queryBus.execute<
      PageDevelopmentProfilesQuery,
      PaginationResult<DevelopmentProfileProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post('sync')
  @ApiOperation({ summary: '从 Employee 表同步新锐生/实习生到发展档案' })
  async syncFromEmployee() {
    try {
      const employees = await this.prisma.employee.findMany({
        where: {
          OR: [
            { position: { contains: '新锐生' } },
            { position: { contains: '实习生' } },
          ],
        },
      });
      const matchedIds = employees.map((e) => e.employeeId);

      let syncCount = 0;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (const emp of employees) {
        const existing = await this.prisma.developmentProfile.findUnique({
          where: { employeeId: emp.employeeId },
        });

        const data = {
          employeeId: emp.employeeId,
          name: emp.name,
          age: emp.age ?? null,
          gender: emp.gender,
          educationTag: emp.educationTag || null,
          major: emp.major || null,
          entryDate: emp.entryDate,
          center: emp.center,
          selectionTag: emp.selectionTag || null,
          position: emp.position || null,
          latestRecordDate: today,
        };

        if (existing) {
          await this.prisma.developmentProfile.update({
            where: { id: existing.id },
            data,
          });
        } else {
          await this.prisma.developmentProfile.create({ data });
        }
        syncCount++;
      }

      const toRemove = await this.prisma.developmentProfile.findMany({
        where: { employeeId: { notIn: matchedIds } },
        select: { employeeId: true },
      });
      const removeIds = toRemove.map((r) => r.employeeId);
      if (removeIds.length > 0) {
        await this.prisma.developmentProfile.deleteMany({
          where: { employeeId: { in: removeIds } },
        });
      }

      return ApiRes.success({
        synced: syncCount,
        removed: removeIds.length,
      });
    } catch (error) {
      return ApiRes.error(500, '同步失败：' + error.message);
    }
  }

  @Put(':id/extra-info')
  @ApiOperation({ summary: '更新扩展信息' })
  async updateExtraInfo(
    @Param('id') id: number,
    @Body() body: { extraInfo: any },
  ) {
    const result = await this.prisma.developmentProfile.update({
      where: { id },
      data: { extraInfo: body.extraInfo },
    });
    return ApiRes.success(result);
  }

  @Put(':id/training-direction')
  @ApiOperation({ summary: '更新培养方向' })
  async updateTrainingDirection(
    @Param('id') id: number,
    @Body() body: { trainingDirection: string | null },
  ) {
    const result = await this.prisma.developmentProfile.update({
      where: { id },
      data: { trainingDirection: body.trainingDirection ?? null },
    });
    return ApiRes.success(result);
  }
}
