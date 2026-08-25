import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';

import { Dashboard1Service } from '@app/base-system/lib/bounded-contexts/iam/dashboard1/dashboard1.service';

import { ApiRes } from '@lib/infra/rest/res.response';

import { resolveActiveProvince } from './resolve-active-province.util';

@ApiTags('看板')
@Controller('dashboard1')
export class Dashboard1Controller {
  constructor(private readonly dashboard1Service: Dashboard1Service) {}

  @Get('province')
  @ApiOperation({ summary: '省区指标看板' })
  @ApiQuery({
    name: 'period',
    required: false,
    description: '时间段，如 2025-06 或 2025-Q2',
  })
  async provinceIndicators(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const province = resolveActiveProvince(req);
    const data =
      await this.dashboard1Service.getProvinceIndicators(currentPeriod, province);
    return ApiRes.success(data);
  }

  @Get('center')
  @ApiOperation({ summary: '中心指标看板' })
  @ApiQuery({ name: 'period', required: false })
  async centerIndicators(@Query('period') period?: string, @Req() req?: any) {
    const currentPeriod = period || this.getDefaultPeriod();
    const province = resolveActiveProvince(req);
    const data =
      await this.dashboard1Service.getCenterIndicators(currentPeriod, province);
    return ApiRes.success(data);
  }

  private getDefaultPeriod(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
}
