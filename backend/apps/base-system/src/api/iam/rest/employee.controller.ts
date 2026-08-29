import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FastifyRequest } from 'fastify';
import * as xlsx from 'xlsx';

import { CreateEmployeeCommand } from '@app/base-system/lib/bounded-contexts/iam/employee/commands/create-employee.command';
import { DeleteEmployeeCommand } from '@app/base-system/lib/bounded-contexts/iam/employee/commands/delete-employee.command';
import { DeleteEmployeesCommand } from '@app/base-system/lib/bounded-contexts/iam/employee/commands/delete-employees.command';
import {
  ImportEmployeeCommand,
  ImportEmployeeRow,
} from '@app/base-system/lib/bounded-contexts/iam/employee/commands/import-employee.command';
import {
  ImportSelectionTagCommand,
  ImportSelectionTagRow,
} from '@app/base-system/lib/bounded-contexts/iam/employee/commands/import-selection-tag.command';
import { UpdateEmployeeCommand } from '@app/base-system/lib/bounded-contexts/iam/employee/commands/update-employee.command';
import {
  EmployeeReadModel,
  EmployeeProperties,
} from '@app/base-system/lib/bounded-contexts/iam/employee/domain/employee.read.model';
import { PageEmployeesQuery } from '@app/base-system/lib/bounded-contexts/iam/employee/queries/page-employees.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { PageEmployeesDto } from '../dto/page-employees.dto';

@ApiTags('在职表')
@Controller('employee')
export class EmployeeController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询在职信息' })
  @ApiResponseDoc({ type: EmployeeReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageEmployeesDto,
  ): Promise<ApiRes<PaginationResult<EmployeeProperties>>> {
    const query = new PageEmployeesQuery({
      current: queryDto.current,
      size: queryDto.size,
      name: queryDto.name,
      center: queryDto.center,
      position: queryDto.position,
      jobLevel: queryDto.jobLevel,
      entryDateStart: queryDto.entryDateStart,
      entryDateEnd: queryDto.entryDateEnd,
      educationExclude: queryDto.educationExclude,
      educationInclude: queryDto.educationInclude,
      selectionTag: queryDto.selectionTag,
      pinyin: queryDto.pinyin, // ✅ 补充这一行
    });
    const result = await this.queryBus.execute<
      PageEmployeesQuery,
      PaginationResult<EmployeeProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: '新增在职信息' })
  async create(@Body() dto: CreateEmployeeDto) {
    const result = await this.commandBus.execute(
      new CreateEmployeeCommand(dto),
    );
    return ApiRes.success(result);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新在职信息' })
  async update(
    @Param('id') id: number,
    @Body() dto: Partial<CreateEmployeeDto>,
  ) {
    const result = await this.commandBus.execute(
      new UpdateEmployeeCommand(id, dto),
    );
    return ApiRes.success(result);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除在职信息' })
  async remove(@Param('id') id: number) {
    const result = await this.commandBus.execute(new DeleteEmployeeCommand(id));
    return ApiRes.success(result);
  }

  @Delete('batch/delete')
  @ApiOperation({ summary: '批量删除在职信息' })
  async removeBatch(@Body() body: { ids: number[] }) {
    const ids = Array.isArray(body?.ids) ? body.ids : [];
    if (ids.length === 0) {
      return ApiRes.error(400, '请选择要删除的记录');
    }
    const result = await this.commandBus.execute<
      DeleteEmployeesCommand,
      { deleted: number }
    >(new DeleteEmployeesCommand(ids));
    return ApiRes.success(result);
  }

  /**
   * 导入 Excel（使用 @fastify/multipart）
   * 前端表单字段名必须为 'file'
   */
  @Post('import')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '导入 Excel 员工数据' })
  async importExcel(@Req() req: FastifyRequest) {
    // 1. 获取上传的文件（字段名 'file'）
    const file = await req.file();
    if (!file) {
      return ApiRes.error(400, '请上传文件');
    }

    // 2. 检查文件扩展名
    if (!file.filename.match(/\.(xlsx|xls)$/)) {
      return ApiRes.error(400, '仅支持 Excel 文件');
    }

    // 3. 读取文件 buffer
    const buffer = await file.toBuffer();

    // 4. 解析 Excel
    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(buffer, { type: 'buffer' });
    } catch {
      return ApiRes.error(400, 'Excel 文件解析失败');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawData: any[] = xlsx.utils.sheet_to_json(worksheet, {
      defval: '',
    });
    if (!rawData.length) {
      return ApiRes.error(400, 'Excel 文件无数据');
    }

    // 5. 清洗表头（去除不可见字符、空格）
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
      '入职日期',
      '七级单位',
      '职级',
      '岗位名称',
      '学历标签',
      '一级条线',
    ];
    const missingHeaders = requiredHeaders.filter(
      (h) => !(h in cleanedFirstRow),
    );
    if (missingHeaders.length) {
      return ApiRes.error(
        400,
        `Excel 表头缺少必要字段：${missingHeaders.join(', ')}`,
      );
    }

    // 6. 逐行转换数据
    const rows: ImportEmployeeRow[] = [];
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

      rows.push({
        employeeId: (cleanedRow['工号'] || '').toString().trim(),
        name: (cleanedRow['姓名'] || '').toString().trim(),
        age:
          cleanedRow['年龄'] === undefined || cleanedRow['年龄'] === ''
            ? null
            : Number(cleanedRow['年龄']),
        gender: (cleanedRow['性别'] || '').toString().trim(),
        entryDate: parseDate(cleanedRow['入职日期']),
        center: (cleanedRow['七级单位'] || '').toString().trim(),
        selectionTag: null,
        jobLevel: (cleanedRow['职级'] || '').toString().trim(),
        position: (cleanedRow['岗位名称'] || '').toString().trim(),
        educationTag: (cleanedRow['学历标签'] || '').toString().trim() || null,
        major: (cleanedRow['最高学历专业'] || '').toString().trim() || null,
        firstLine: (cleanedRow['一级条线'] || '').toString().trim() || null,
        elimination: null, // 暂无对应列
      });
    }

    if (rows.length === 0) {
      return ApiRes.error(400, '无有效数据行');
    }

    // 7. 调用命令处理器导入数据
    const result = await this.commandBus.execute<
      ImportEmployeeCommand,
      { success: number; errors: string[] }
    >(new ImportEmployeeCommand(rows));

    return ApiRes.success(result);
  }

  /**
   * 导入选拔标签 Excel
   * 根据"通过任职资格认证"列判断是否同步"能力级别"到选拔标签
   * 前端表单字段名必须为 'file'
   */
  @Post('import-selection-tag')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '导入选拔标签 Excel' })
  async importSelectionTag(
    @Req() req: FastifyRequest,
    @Query('startDate') startDate?: string,
  ) {
    const file = await req.file();
    if (!file) {
      return ApiRes.error(400, '请上传文件');
    }

    if (!file.filename.match(/\.(xlsx|xls)$/)) {
      return ApiRes.error(400, '仅支持 Excel 文件');
    }

    const buffer = await file.toBuffer();

    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(buffer, { type: 'buffer' });
    } catch {
      return ApiRes.error(400, 'Excel 文件解析失败');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawData: any[] = xlsx.utils.sheet_to_json(worksheet, {
      defval: '',
    });
    if (!rawData.length) {
      return ApiRes.error(400, 'Excel 文件无数据');
    }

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
      '人员工号',
      '能力级别',
      '通过任职资格认证',
    ];
    const missingHeaders = requiredHeaders.filter(
      (h) => !(h in cleanedFirstRow),
    );
    if (missingHeaders.length) {
      return ApiRes.error(
        400,
        `Excel 表头缺少必要字段：${missingHeaders.join(', ')}`,
      );
    }

    // 日期解析：兼容 Excel 序列号与字符串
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

    const rows: ImportSelectionTagRow[] = [];
    for (const row of rawData) {
      const cleanedRow: Record<string, any> = {};
      for (const key of Object.keys(row)) {
        cleanedRow[cleanStr(key)] = row[key];
      }
      if (Object.values(cleanedRow).every((v) => !v || v === '')) continue;

      rows.push({
        employeeId: (cleanedRow['人员工号'] || '').toString().trim(),
        capabilityLevel: (cleanedRow['能力级别'] || '').toString().trim(),
        certificationResult: (cleanedRow['通过任职资格认证'] || '').toString().trim(),
        certificationDate: parseDate(cleanedRow['任职资格获得时间']),
      });
    }

    if (rows.length === 0) {
      return ApiRes.error(400, '无有效数据行');
    }

    const result = await this.commandBus.execute<
      ImportSelectionTagCommand,
      { success: number; skipped: number; errors: string[] }
    >(new ImportSelectionTagCommand(rows, startDate));

    return ApiRes.success(result);
  }
}
