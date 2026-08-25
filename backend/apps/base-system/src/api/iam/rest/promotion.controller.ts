import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as xlsx from 'xlsx';

import {
  ImportPromotionCommand,
  ImportPromotionRow,
} from '@app/base-system/lib/bounded-contexts/iam/promotion/commands/import-promotion.command';
import {
  PromotionReadModel,
  PromotionProperties,
} from '@app/base-system/lib/bounded-contexts/iam/promotion/domain/promotion.read.model';
import { PagePromotionsQuery } from '@app/base-system/lib/bounded-contexts/iam/promotion/queries/page-promotions.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';


import { PagePromotionsDto } from '../dto/page-promotions.dto';

@ApiTags('新锐生晋升表')
@Controller('promotion')
export class PromotionController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询新锐生晋升信息' })
  @ApiResponseDoc({ type: PromotionReadModel, isPaged: true })
  async page(
    @Query() queryDto: PagePromotionsDto,
  ): Promise<ApiRes<PaginationResult<PromotionProperties>>> {
    const query = new PagePromotionsQuery({
      current: queryDto.current,
      size: queryDto.size,
      transferDateStart: queryDto.transferDateStart,
      transferDateEnd: queryDto.transferDateEnd,
      preLevel: queryDto.preLevel,
      prePosition: queryDto.prePosition,
      postLevel: queryDto.postLevel,
      postPosition: queryDto.postPosition,
    });
    const result = await this.queryBus.execute<
      PagePromotionsQuery,
      PaginationResult<PromotionProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post('import')
  @ApiOperation({ summary: '导入Excel批量新增新锐生晋升信息' })
  async importExcel(@Body() body: { file: string }) {
    if (!body.file) return ApiRes.error(400, '请上传文件');

    const buffer = Buffer.from(body.file, 'base64');
    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(buffer, { type: 'buffer' });
    } catch {
      return ApiRes.error(400, 'Excel 文件解析失败');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawData: any[] = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

    if (!rawData.length) return ApiRes.error(400, 'Excel 文件无数据');

    // 清理零宽字符和空格
    const cleanStr = (str: string) =>
      str
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/\s+/g, '')
        .trim();

    const firstRow = rawData[0];
    const cleanedFirstRow: Record<string, any> = {};
    for (const key of Object.keys(firstRow)) {
      cleanedFirstRow[cleanStr(key)] = firstRow[key];
    }

    const requiredHeaders = [
      '工号',
      '姓名',
      '性别',
      '异动生效日期',
      '异动类型',
      '异动前七级单位',
      '异动前职级',
      '异动前岗位',
      '异动后七级单位',
      '异动后岗位',
      '异动后职级',
      '在离职状态',
    ];
    const missingHeaders = requiredHeaders.filter(
      (h) => !(h in cleanedFirstRow),
    );
    if (missingHeaders.length) {
      return ApiRes.error(
        400,
        `Excel 表头缺少必要字段：${missingHeaders.join(', ')}。清洗后表头：${Object.keys(cleanedFirstRow).join(', ')}`,
      );
    }

    // 状态映射
    const statusMap: Record<string, string> = {
      在职: 'active',
      离职: 'inactive',
      试用期: 'probation',
      停薪留职: 'suspended',
    };

    const rows: ImportPromotionRow[] = [];
    for (const row of rawData) {
      const cleanedRow: Record<string, any> = {};
      for (const key of Object.keys(row)) {
        cleanedRow[cleanStr(key)] = row[key];
      }
      if (Object.values(cleanedRow).every((v) => !v || v === '')) continue;

      const parseDate = (rawDate: any) => {
        if (!rawDate) return '';
        if (typeof rawDate === 'number') {
          const date = xlsx.SSF.parse_date_code(rawDate);
          return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
        }
        const parsed = new Date(rawDate);
        return isNaN(parsed.getTime())
          ? rawDate.toString().trim()
          : parsed.toISOString().slice(0, 10);
      };

      const rawStatus = (cleanedRow['在离职状态'] || '').toString().trim();
      const mappedStatus = statusMap[rawStatus] || rawStatus;

      rows.push({
        employeeId: (cleanedRow['工号'] || '').toString().trim(),
        name: (cleanedRow['姓名'] || '').toString().trim(),
        gender: (cleanedRow['性别'] || '').toString().trim(),
        transferDate: parseDate(cleanedRow['异动生效日期']),
        transferType: (cleanedRow['异动类型'] || '').toString().trim(),
        preCenter: (cleanedRow['异动前七级单位'] || '').toString().trim(),
        preLevel: (cleanedRow['异动前职级'] || '').toString().trim(),
        prePosition: (cleanedRow['异动前岗位'] || '').toString().trim(),
        postCenter: (cleanedRow['异动后七级单位'] || '').toString().trim(),
        postLevel: (cleanedRow['异动后职级'] || '').toString().trim(),
        postPosition: (cleanedRow['异动后岗位'] || '').toString().trim(),
        status: mappedStatus,
      });
    }

    if (rows.length === 0) return ApiRes.error(400, '无有效数据行');

    const result = await this.commandBus.execute<
      ImportPromotionCommand,
      { success: number; errors: string[] }
    >(new ImportPromotionCommand(rows));

    return ApiRes.success(result);
  }
}
