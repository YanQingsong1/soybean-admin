import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { ProvinceService } from '@app/base-system/lib/bounded-contexts/iam/province/province.service';

import { ApiRes } from '@lib/infra/rest/res.response';

import { resolveActiveProvince } from './resolve-active-province.util';

@ApiTags('省区配置')
@Controller('province')
export class ProvinceController {
  constructor(private readonly provinceService: ProvinceService) {}

  // ==================== 省区管理 ====================

  @Get('list')
  @ApiOperation({ summary: '获取所有省区列表' })
  async listProvinces() {
    const data = await this.provinceService.listProvinces();
    return ApiRes.success(data);
  }

  @Post('province')
  @ApiOperation({ summary: '新增省区' })
  async createProvince(
    @Body() body: {
      id: string;
      code: string;
      name: string;
      description?: string;
      sortOrder?: number;
    },
    @Req() req: any,
  ) {
    const data = await this.provinceService.createProvince({
      ...body,
      createdBy: req.user?.uid || '-1',
    });
    return ApiRes.success(data);
  }

  @Put('province/:id')
  @ApiOperation({ summary: '更新省区' })
  async updateProvince(
    @Param('id') id: string,
    @Body() body: {
      name?: string;
      description?: string;
      sortOrder?: number;
      status?: any;
    },
  ) {
    const data = await this.provinceService.updateProvince(id, body);
    return ApiRes.success(data);
  }

  @Delete('province/:id')
  @ApiOperation({ summary: '删除省区' })
  async deleteProvince(@Param('id') id: string) {
    const data = await this.provinceService.deleteProvince(id);
    return ApiRes.success(data);
  }

  // ==================== 省区-中心映射管理 ====================

  @Get('centers')
  @ApiOperation({ summary: '获取中心列表（可按省区过滤）' })
  async listCenters(@Query('province') province?: string) {
    const data = await this.provinceService.listCenters(province);
    return ApiRes.success(data);
  }

  @Get('my-centers')
  @ApiOperation({ summary: '获取当前用户激活省区对应的中心列表' })
  async getMyCenters(@Req() req: any) {
    const province = resolveActiveProvince(req);
    const data = await this.provinceService.listCenters(province);
    return ApiRes.success(data);
  }

  @Post('center')
  @ApiOperation({ summary: '新增中心' })
  async createCenter(
    @Body() body: {
      province: string;
      center: string;
      centerCode?: string;
      sortOrder?: number;
    },
  ) {
    const data = await this.provinceService.createCenter(body);
    return ApiRes.success(data);
  }

  @Put('center/:id')
  @ApiOperation({ summary: '更新中心' })
  async updateCenter(
    @Param('id') id: number,
    @Body() body: {
      center?: string;
      centerCode?: string;
      sortOrder?: number;
      status?: any;
    },
  ) {
    const data = await this.provinceService.updateCenter(Number(id), body);
    return ApiRes.success(data);
  }

  @Delete('center/:id')
  @ApiOperation({ summary: '删除中心' })
  async deleteCenter(@Param('id') id: number) {
    const data = await this.provinceService.deleteCenter(Number(id));
    return ApiRes.success(data);
  }
}
