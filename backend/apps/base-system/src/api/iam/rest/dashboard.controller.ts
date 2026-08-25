import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';

import { ApiRes } from '@lib/infra/rest/res.response';

import { DashboardService } from '../../../lib/bounded-contexts/iam/dashboard/dashboard.service';
import { resolveActiveProvince } from './resolve-active-province.util';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  private getProvince(req: any): string {
    return resolveActiveProvince(req);
  }

  @Get('summary')
  async getSummary(
    @Query('viewType') viewType: string,
    @Query('year') year: number,
    @Query('month') month?: number,
    @Query('quarter') quarter?: number,
    @Query('center') center: string = '全部',
    @Req() req?: any,
  ) {
    const data = await this.service.getSummary(
      viewType,
      year,
      center,
      month,
      quarter,
      this.getProvince(req),
    );
    return ApiRes.success(data);
  }

  @Get('entry-trend')
  async entryTrend(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('centers') centers: string = '全部',
    @Req() req?: any,
  ) {
    const centerArr = centers.split(',');
    const data = await this.service.getEntryTrend(
      startDate,
      endDate,
      centerArr,
      this.getProvince(req),
    );
    return ApiRes.success(data);
  }

  @Get('entry-details')
  async getEntryDetails(
    @Query('year') year: number,
    @Query('quarter') quarter?: number,
    @Query('month') month?: number,
    @Req() req?: any,
  ) {
    const data = await this.service.getEntryDetails(year, quarter, month, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Get('appointment-distribution')
  async getAppointmentDistribution(
    @Query('center') center: string = '全部',
    @Query('year') year?: number,
    @Query('quarter') quarter?: number,
    @Query('month') month?: number,
    @Req() req?: any,
  ) {
    const data = await this.service.getAppointmentDistribution(
      center,
      year,
      quarter,
      month,
      this.getProvince(req),
    );
    return ApiRes.success(data);
  }

  @Get('selection-eligible')
  async getSelectionEligible(@Query('selectionDate') selectionDate: string, @Req() req?: any) {
    if (!selectionDate) return ApiRes.success({ list: [] });
    const list = await this.service.getSelectionEligible(selectionDate, this.getProvince(req));
    return ApiRes.success(list);
  }

  @Get('target')
  async getTarget(
    @Query('viewType') viewType: string,
    @Query('periodKey') periodKey: string,
    @Query('center') center: string,
    @Req() req?: any,
  ) {
    const data = await this.service.getTarget(viewType, periodKey, center, this.getProvince(req));
    return ApiRes.success(data);
  }

  @Post('target')
  async saveTarget(
    @Body()
    body: {
      viewType: string;
      periodKey: string;
      center: string;
      entryTarget: number;
      retentionTarget: number;
      appointmentTarget: number;
    },
    @Req() req?: any,
  ) {
    await this.service.saveTarget({
      ...body,
      province: this.getProvince(req),
    });
    return ApiRes.ok();
  }

  @Get('entry-details-by-range')
  async getEntryDetailsByRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('centers') centers?: string,
    @Req() req?: any,
  ) {
    const province = this.getProvince(req);
    // 未传 centers 时，动态获取当前省区的中心列表
    let centerArr: string[];
    if (centers) {
      centerArr = centers.split(',');
    } else {
      // 通过 service 内部获取中心列表，这里直接传空让 service 处理
      centerArr = [];
    }
    const data = await this.service.getEntryDetailsByRange(
      startDate,
      endDate,
      centerArr,
      province,
    );
    return ApiRes.success(data);
  }

  @Get('appointment-details')
  async getAppointmentDetails(
    @Query('year') year: number,
    @Query('quarter') quarter?: number,
    @Query('month') month?: number,
    @Req() req?: any,
  ) {
    const data = await this.service.getAppointmentDetails(year, quarter, month, this.getProvince(req));
    return ApiRes.success(data);
  }
}
