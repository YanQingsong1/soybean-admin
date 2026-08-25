import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Post,
  Query,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FastifyRequest, FastifyReply } from 'fastify';
import * as xlsx from 'xlsx';

import { ApiRes } from '@lib/infra/rest/res.response';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

@ApiTags('指标设置')
@Controller('indicator-settings')
export class IndicatorSettingController {
  private readonly logger = new Logger(IndicatorSettingController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: '获取所有指标设置' })
  async getAll(@Query('key') key?: string) {
    const where: any = {};
    if (key) where.key = key;
    const list = await this.prisma.indicatorSetting.findMany({ where });
    return ApiRes.success(list);
  }

  @Put(':key')
  @ApiOperation({ summary: '批量保存某个 key 的多条设置（先删后插）' })
  async update(
    @Param('key') key: string,
    @Body()
    dto: {
      settings: {
        period: string;
        center?: string;
        target: number;
        basic: number;
      }[];
    },
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.indicatorSetting.deleteMany({ where: { key } });
      if (dto.settings.length > 0) {
        const data = dto.settings.map((s) => ({
          key,
          period: s.period,
          center: s.center || null,
          target: s.target,
          basic: s.basic,
        }));
        await tx.indicatorSetting.createMany({ data });
      }
    });
    return ApiRes.success({});
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '导入 Excel 批量设置指标' })
  async importExcel(@Req() req: FastifyRequest) {
    const file = await req.file();
    if (!file) return ApiRes.error(400, '请上传文件');

    const isValidExt = /\.(xlsx|xls)$/i.test(file.filename);
    const allowedMime = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/octet-stream',
    ];
    if (!isValidExt || !allowedMime.includes(file.mimetype)) {
      return ApiRes.error(400, '仅支持 .xlsx 或 .xls 格式的 Excel 文件');
    }

    const buffer = await file.toBuffer();
    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(buffer, { type: 'buffer' });
    } catch {
      return ApiRes.error(400, 'Excel 文件解析失败，请检查文件是否损坏');
    }

    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows: any[][] = xlsx.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
    });
    if (!rows || rows.length < 2)
      return ApiRes.error(400, 'Excel 文件中无数据');

    const cleanStr = (str: any): string => {
      if (typeof str !== 'string')
        return str === undefined || str === null ? '' : String(str);
      return str
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/[　\s]+/g, ' ')
        .trim();
    };

    const rawHeaders = rows[0].map((cell: any) => cleanStr(cell));
    const columnMapping = {
      key: ['指标键', '指标key', 'KEY', '指标代码'],
      period: ['时间段', '周期', '时间'],
      center: ['中心', '中心名称', '地区'],
      target: ['目标值', '目标', 'target'],
      basic: ['基础值', '基础', 'basic'],
    };

    const colIndex: Record<string, number> = {};
    for (const [field, aliases] of Object.entries(columnMapping)) {
      const idx = rawHeaders.findIndex((h) =>
        aliases.some((alias) => h === alias),
      );
      if (idx === -1 && field !== 'center') {
        return ApiRes.error(400, `缺少必要列：${aliases.join(' 或 ')}`);
      }
      colIndex[field] = idx;
    }

    const allowedCenters = ['郑州', '漯河', '新乡', '商丘'];
    const errors: string[] = [];
    const validRows: Array<{
      key: string;
      period: string;
      center: string | null;
      target: number;
      basic: number;
    }> = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (
        row.every(
          (cell: any) =>
            cell === undefined || cell === null || String(cell).trim() === '',
        )
      )
        continue;

      const getCell = (field: string) => {
        const idx = colIndex[field];
        return idx !== undefined && idx < row.length ? row[idx] : '';
      };

      const keyRaw = cleanStr(getCell('key'));
      const periodRaw = cleanStr(getCell('period'));
      const centerRaw = cleanStr(getCell('center'));
      const targetRaw = cleanStr(getCell('target'));
      const basicRaw = cleanStr(getCell('basic'));

      if (!keyRaw) {
        errors.push(`第 ${i + 1} 行：指标键不能为空`);
        continue;
      }
      if (!periodRaw) {
        errors.push(`第 ${i + 1} 行：时间段不能为空`);
        continue;
      }
      if (targetRaw === '') {
        errors.push(`第 ${i + 1} 行：目标值不能为空`);
        continue;
      }
      if (basicRaw === '') {
        errors.push(`第 ${i + 1} 行：基础值不能为空`);
        continue;
      }

      const targetNum = parseFloat(targetRaw);
      const basicNum = parseFloat(basicRaw);
      if (isNaN(targetNum) || isNaN(basicNum)) {
        errors.push(`第 ${i + 1} 行：目标值或基础值不是有效数字`);
        continue;
      }

      let centerValue: string | null = null;
      if (centerRaw !== '') {
        if (!allowedCenters.includes(centerRaw)) {
          errors.push(
            `第 ${i + 1} 行：中心“${centerRaw}”不在允许列表中（${allowedCenters.join('、')}）`,
          );
          continue;
        }
        centerValue = centerRaw;
      }

      validRows.push({
        key: keyRaw,
        period: periodRaw,
        center: centerValue,
        target: targetNum,
        basic: basicNum,
      });
    }

    if (validRows.length === 0) {
      return ApiRes.error(
        400,
        errors.length ? `无有效数据行：${errors.join('；')}` : '无有效数据行',
      );
    }

    let successCount = 0;
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const row of validRows) {
          const existing = await tx.indicatorSetting.findFirst({
            where: {
              key: row.key,
              period: row.period,
              center: row.center,
            },
          });

          if (existing) {
            await tx.indicatorSetting.update({
              where: { id: existing.id },
              data: { target: row.target, basic: row.basic },
            });
          } else {
            await tx.indicatorSetting.create({
              data: {
                key: row.key,
                period: row.period,
                center: row.center,
                target: row.target,
                basic: row.basic,
              },
            });
          }
          successCount++;
        }
      });
    } catch (err: any) {
      return ApiRes.error(500, `数据库操作失败：${err.message}`);
    }

    return ApiRes.success({ success: successCount, errors });
  }

  @Get('template/download')
  @ApiOperation({ summary: '下载指标设置导入模板' })
  async downloadTemplate(@Res() res: FastifyReply) {
    const header = ['指标键', '时间段', '中心', '目标值', '基础值'];
    const exampleRows = [
      ['province_supervisor_ug_all', '2025-06', '', '48.21', '23.22'],
      ['center_supervisor_ug', '2025-06', '郑州', '15.83', '10.00'],
    ];

    const ws = xlsx.utils.aoa_to_sheet([header, ...exampleRows]);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, '指标设置');

    const excelBuffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.header(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.header(
      'Content-Disposition',
      'attachment; filename="indicator_template.xlsx"',
    );
    res.send(excelBuffer);
  }
}
