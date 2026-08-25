import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as xlsx from 'xlsx';

import {
  ImportResignedStudentCommand,
  ImportResignedRow,
} from '@app/base-system/lib/bounded-contexts/iam/resigned-student/commands/import-resigned-student.command';
import {
  ResignedStudentReadModel,
  ResignedStudentProperties,
} from '@app/base-system/lib/bounded-contexts/iam/resigned-student/domain/resigned-student.read.model';
import { PageResignedStudentsQuery } from '@app/base-system/lib/bounded-contexts/iam/resigned-student/queries/page-resigned-students.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';


import { PageResignedStudentsDto } from '../dto/page-resigned-students.dto';

@ApiTags('新锐生离职表')
@Controller('resigned-student')
export class ResignedStudentController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询新锐生离职信息' })
  @ApiResponseDoc({ type: ResignedStudentReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageResignedStudentsDto,
  ): Promise<ApiRes<PaginationResult<ResignedStudentProperties>>> {
    const query = new PageResignedStudentsQuery({
      current: queryDto.current,
      size: queryDto.size,
      name: queryDto.name,
      center: queryDto.center,
      selectionTag: queryDto.selectionTag,
      entryDateStart: queryDto.entryDateStart,
      entryDateEnd: queryDto.entryDateEnd,
      leaveDateStart: queryDto.leaveDateStart,
      leaveDateEnd: queryDto.leaveDateEnd,
    });
    const result = await this.queryBus.execute<
      PageResignedStudentsQuery,
      PaginationResult<ResignedStudentProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post('import')
  @ApiOperation({ summary: '导入Excel批量新增新锐生离职信息' })
  async importExcel(@Body() body: { file: string }) {
    if (!body.file) {
      return ApiRes.error(400, '请上传文件');
    }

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

    if (!rawData.length) {
      return ApiRes.error(400, 'Excel 文件无数据');
    }

    // 清理表头（去除零宽字符和空格）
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

    // 必填表头（包含岗位名称）
    const requiredHeaders = [
      '工号',
      '姓名',
      '性别',
      '入职日期',
      '七级单位',
      '离职日期',
      '离职原因',
      '岗位名称', // 现在必填
    ];
    const missingHeaders = requiredHeaders.filter(
      (h) => !(h in cleanedFirstRow),
    );
    if (missingHeaders.length) {
      return ApiRes.error(
        400,
        `Excel 表头缺少必要字段：${missingHeaders.join(', ')}。当前表头：${Object.keys(cleanedFirstRow).join(', ')}`,
      );
    }

    const rows: ImportResignedRow[] = [];
    for (const row of rawData) {
      const cleanedRow: Record<string, any> = {};
      for (const key of Object.keys(row)) {
        cleanedRow[cleanStr(key)] = row[key];
      }

      if (Object.values(cleanedRow).every((v) => !v || v === '')) continue;

      // 日期处理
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

      // 修复：从清洗后的行中读取岗位名称
      const rawPosition = cleanedRow['岗位名称'] ?? null;
      const position = rawPosition ? rawPosition.toString().trim() : null;

      rows.push({
        employeeId: (cleanedRow['工号'] || '').toString().trim(),
        name: (cleanedRow['姓名'] || '').toString().trim(),
        gender: (cleanedRow['性别'] || '').toString().trim(),
        entryDate: parseDate(cleanedRow['入职日期']),
        center: (cleanedRow['七级单位'] || '').toString().trim(),
        leaveDate: parseDate(cleanedRow['离职日期']),
        leaveReason: (cleanedRow['离职原因'] || '').toString().trim() || null,
        selectionTag: null,
        position, // 正确赋值
      });
    }

    if (rows.length === 0) {
      return ApiRes.error(400, '无有效数据行');
    }

    const result = await this.commandBus.execute<
      ImportResignedStudentCommand,
      { success: number; errors: string[] }
    >(new ImportResignedStudentCommand(rows));

    return ApiRes.success(result);
  }
}
