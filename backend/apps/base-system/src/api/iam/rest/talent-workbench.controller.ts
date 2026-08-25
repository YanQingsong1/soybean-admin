import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
} from '@nestjs/common';

import { TalentWorkbenchService } from '@app/base-system/lib/bounded-contexts/iam/talent/talent-workbench.service';
import { WpsSyncService } from '@app/base-system/lib/bounded-contexts/iam/talent/wps-sync.service';

import { ApiRes } from '@lib/infra/rest/res.response';
import { resolveActiveProvince } from './resolve-active-province.util';

@Controller('talent-workbench')
export class TalentWorkbenchController {
  constructor(
    private readonly service: TalentWorkbenchService,
    private readonly wpsSync: WpsSyncService,
  ) {}

  private getProvince(req: any): string {
    return resolveActiveProvince(req);
  }

  // ========== 育 ==========
  @Post('training/sync/:tab')
  async syncTraining(@Param('tab') tab: string) {
    let result;
    if (tab === '非操作主管')
      result = await this.service.syncTrainingNonOpSupervisor();
    else if (tab === '操作主管')
      result = await this.service.syncTrainingOpSupervisor();
    else if (tab === '新锐生')
      result = await this.service.syncTrainingNewTalent();
    else return ApiRes.error(400, '无效的tab');
    return ApiRes.success(result);
  }

  @Get('training/list')
  async listTraining(
    @Query() params: {
      tab: string;
      center?: string;
      status?: string;
      page: number;
      pageSize: number;
    },
    @Req() req: any,
  ) {
    const data = await this.service.listTraining?.({
      ...params,
      province: this.getProvince(req),
    });
    return ApiRes.success(data || { records: [], total: 0 });
  }

  @Put('training/:id')
  async updateTraining(@Param('id') id: number, @Body() data: any) {
    await this.service.updateTrainingItem?.(id, data);
    return ApiRes.success({});
  }

  // ========== 任 ==========
  @Get('appointment/list')
  async listAppointments(@Query() params: any, @Req() req: any) {
    const data = await this.service.listAppointments({
      ...params,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Post('appointment')
  async createAppointment(@Body() data: any) {
    await this.service.createAppointment(data);
    return ApiRes.success({});
  }

  @Post('appointment/sync')
  async syncAppointment() {
    const result = await this.service.syncAppointment();
    return ApiRes.success(result);
  }

  @Put('appointment/:id')
  async updateAppointment(@Param('id') id: number, @Body() data: any) {
    await this.service.updateAppointment(id, data);
    return ApiRes.success({});
  }

  @Delete('appointment/:id')
  async deleteAppointment(@Param('id') id: number) {
    await this.service.deleteAppointment(id);
    return ApiRes.success({});
  }

  // ========== 汰 - 淘汰中 ==========
  @Get('elimination/list')
  async listEliminations(@Query() params: any, @Req() req: any) {
    const data = await this.service.listEliminations({
      ...params,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Post('elimination')
  async createElimination(@Body() data: any) {
    await this.service.createElimination(data);
    return ApiRes.success({});
  }

  @Put('elimination/:id')
  async updateElimination(@Param('id') id: number, @Body() data: any) {
    await this.service.updateElimination(id, data);
    return ApiRes.success({});
  }

  @Delete('elimination/:id')
  async deleteElimination(@Param('id') id: number) {
    await this.service.deleteElimination(id);
    return ApiRes.success({});
  }

  // ========== 汰 - 淘汰池 ==========
  @Post('elimination-pool/sync/:tab')
  async syncEliminationPool(@Param('tab') tab: string) {
    await this.service.syncEliminationPool(tab);
    return ApiRes.success({});
  }

  @Get('elimination-pool/list')
  async listEliminationPool(@Query() params: any, @Req() req: any) {
    const data = await this.service.listEliminationPool({
      ...params,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Put('elimination-pool/:id/mark')
  async markEliminated(@Param('id') id: number) {
    await this.service.markEliminated(id);
    return ApiRes.success({});
  }

  @Put('elimination-pool/:id')
  async updateEliminationPool(@Param('id') id: number, @Body() data: any) {
    await this.service.updateEliminationPoolItem?.(id, data);
    return ApiRes.success({});
  }

  @Put('elimination-pool/:id/cancel')
  async cancelEliminated(@Param('id') id: number) {
    await this.service.cancelEliminated(id);
    return ApiRes.success({});
  }

  // ========== 人员盘点 ==========
  @Get('review/list')
  async listReviews(@Query() params: any, @Req() req: any) {
    const data = await this.service.listReviews({
      ...params,
      province: this.getProvince(req),
    });
    return ApiRes.success(data);
  }

  @Get('review/status-options')
  async getReviewStatusOptions(@Query('tabCategory') tabCategory: string) {
    const data = await this.service.getReviewStatusOptions(tabCategory);
    return ApiRes.success(data);
  }

  @Post('review')
  async createReview(@Body() data: any) {
    await this.service.createReview(data);
    return ApiRes.success({});
  }

  @Post('review/sync/:tab')
  async syncReview(@Param('tab') tab: string) {
    const result = await this.service.syncReview(tab);
    return ApiRes.success(result);
  }

  @Put('review/:id')
  async updateReview(@Param('id') id: number, @Body() data: any) {
    await this.service.updateReview(id, data);
    return ApiRes.success({});
  }

  @Delete('review/:id')
  async deleteReview(@Param('id') id: number) {
    await this.service.deleteReview(id);
    return ApiRes.success({});
  }

  // ========== 人员盘点 WPS 双向同步 ==========
  @Post('review/sync-to-wps')
  async syncReviewToWps() {
    const result = await this.wpsSync.syncToWps();
    return ApiRes.success(result);
  }

  @Post('review/sync-from-wps')
  async syncReviewFromWps() {
    const result = await this.wpsSync.syncFromWps();
    return ApiRes.success(result);
  }
}
