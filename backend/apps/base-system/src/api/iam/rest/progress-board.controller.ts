import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { ProgressBoardService } from '@app/base-system/lib/bounded-contexts/iam/talent/progress-board.service';
import { ApiRes } from '@lib/infra/rest/res.response';

import { resolveActiveProvince } from './resolve-active-province.util';

@ApiTags('进度看板')
@Controller('progress-board')
export class ProgressBoardController {
  constructor(
    private readonly progressBoardService: ProgressBoardService,
  ) {}

  private getProvince(req: any): string {
    return resolveActiveProvince(req);
  }

  @Get('supervisor-ug')
  @ApiOperation({ summary: '获取所有主管本科进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getSupervisorUG(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getSupervisorUG(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('operation-supervisor-ug')
  @ApiOperation({ summary: '获取营运主管本科进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getOperationSupervisorUG(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getOperationSupervisorUG(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('team-leader-college')
  @ApiOperation({ summary: '获取组长大专进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getTeamLeaderCollege(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getTeamLeaderCollege(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('four-modernizations')
  @ApiOperation({ summary: '获取所有四化人才进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getFourModernizations(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getFourModernizations(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('operation-four-modernizations')
  @ApiOperation({ summary: '获取营运四化人才进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getOperationFourModernizations(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getOperationFourModernizations(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('network-four-modernizations')
  @ApiOperation({ summary: '获取网管四化人才进度看板（仅省区汇总）' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getNetworkFourModernizations(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getNetworkFourModernizations(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('center-four-modernizations')
  @ApiOperation({ summary: '获取中心四化人才进度看板' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async getCenterFourModernizations(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.getCenterFourModernizations(currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('debug-center')
  @ApiOperation({ summary: '调试中心数据统计' })
  @ApiQuery({ name: 'center', required: true, description: '中心名称，如 新乡' })
  async debugCenter(@Query('center') center: string, @Req() req?: any) {
    const data = await this.progressBoardService.debugCenterData(center, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('debug-centers')
  @ApiOperation({ summary: '调试：查看employee表distinct center值及数量' })
  async debugCenters(@Req() req?: any) {
    const data = await this.progressBoardService.debugCenters(this.getProvince(req));
    return ApiRes.success(data);
  }

  @Post('progress')
  @ApiOperation({ summary: '保存进度数据（单条）' })
  async saveProgress(@Body() body: {
    module: string;
    period: string;
    center: string | null;
    progress: string;
  }, @Req() req?: any) {
    const data = await this.progressBoardService.saveProgress({
      ...body,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Post('progress/batch')
  @ApiOperation({ summary: '按中心批量保存AI总结（自动按【中心】标签拆分）' })
  async saveProgressBatch(@Body() body: {
    module: string;
    period: string;
    summaryText: string;
  }, @Req() req?: any) {
    const data = await this.progressBoardService.saveProgressBatch({
      ...body,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Get('auto-progress')
  @ApiOperation({ summary: '按模块自动生成进度列表（基于 talent_review 评估字段+预计时间+备注）' })
  @ApiQuery({ name: 'module', required: true, description: '模块 key，如 supervisor_ug' })
  @ApiQuery({ name: 'period', required: false, description: '时间段，如 2025-Q3' })
  async generateAutoProgress(
    @Query('module') module: string,
    @Query('period') period?: string,
    @Req() req?: any,
  ) {
    const currentPeriod = period || this.getDefaultPeriod();
    const data = await this.progressBoardService.generateModuleProgress(module, currentPeriod, this.getProvince(req));
    return ApiRes.success(data);
  }

  private getDefaultPeriod(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = Math.floor(now.getMonth() / 3) + 1;
    return `${y}-Q${m}`;
  }
}
