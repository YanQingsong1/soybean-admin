import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import * as xlsx from 'xlsx';

import { CreateNewStudentEntryCommand } from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/commands/create-new-student-entry.command';
import { DeleteNewStudentEntryCommand } from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/commands/delete-new-student-entry.command';
import {
  ImportNewStudentEntryCommand,
  ImportRow,
} from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/commands/import-new-student-entry.command';
import { UpdateNewStudentEntryCommand } from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/commands/update-new-student-entry.command';
import {
  NewStudentEntryReadModel,
  NewStudentEntryProperties,
} from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/domain/new-student-entry.read.model';
import { PageNewStudentEntriesQuery } from '@app/base-system/lib/bounded-contexts/iam/new-student-entry/queries/page-new-student-entries.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import {
  CreateNewStudentEntryDto,
  UpdateNewStudentEntryDto,
} from '../dto/new-student-entry.dto';
import { PageNewStudentEntriesDto } from '../dto/page-new-student-entries.dto';

@ApiTags('新锐生入职表')
@Controller('new-student-entry')
export class NewStudentEntryController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询新锐生入职信息' })
  @ApiResponseDoc({ type: NewStudentEntryReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageNewStudentEntriesDto,
  ): Promise<ApiRes<PaginationResult<NewStudentEntryProperties>>> {
    const query = new PageNewStudentEntriesQuery({
      current: queryDto.current,
      size: queryDto.size,
      employeeId: queryDto.employeeId,
      name: queryDto.name,
      center: queryDto.center,
      selectionTag: queryDto.selectionTag,
      entryDateStart: queryDto.entryDateStart,
      entryDateEnd: queryDto.entryDateEnd,
    });
    const result = await this.queryBus.execute<
      PageNewStudentEntriesQuery,
      PaginationResult<NewStudentEntryProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: '新增新锐生入职信息' })
  async create(@Body() dto: CreateNewStudentEntryDto): Promise<ApiRes<null>> {
    await this.commandBus.execute(
      new CreateNewStudentEntryCommand(
        dto.employeeId,
        dto.name,
        dto.gender,
        dto.entryDate,
        dto.status || 'active',
        dto.center,
        dto.selectionTag || null,
        dto.position || null, // 新增岗位名称
      ),
    );
    return ApiRes.ok();
  }

  @Put(':id')
  @ApiOperation({ summary: '更新新锐生入职信息' })
  async update(
    @Param('id') id: number,
    @Body() dto: UpdateNewStudentEntryDto,
  ): Promise<ApiRes<null>> {
    await this.commandBus.execute(
      new UpdateNewStudentEntryCommand(
        id,
        dto.name,
        dto.gender,
        dto.entryDate,
        dto.status,
        dto.center,
        dto.selectionTag,
        dto.position || null, // 新增岗位名称
      ),
    );
    return ApiRes.ok();
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除新锐生入职信息' })
  async delete(@Param('id') id: number): Promise<ApiRes<null>> {
    await this.commandBus.execute(new DeleteNewStudentEntryCommand(id));
    return ApiRes.ok();
  }

  @Post('import')
  @ApiOperation({ summary: '导入Excel批量新增新锐生入职信息' })
  async importExcel(@Body() body: { file: string }) {
    if (!body.file) {
      return ApiRes.error(400, '请上传文件');
    }

    const buffer = Buffer.from(body.file, 'base64');

    let workbook: xlsx.WorkBook;
    try {
      workbook = xlsx.read(buffer, { type: 'buffer' });
    } catch {
      return ApiRes.error(400, 'Excel 文件解析失败，请检查文件格式');
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawData: any[] = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

    if (!rawData.length) {
      return ApiRes.error(400, 'Excel 文件无数据');
    }

    // 清理表头中的零宽字符、空格等
    const cleanString = (str: string): string => {
      return str
        .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '') // 移除零宽空格、零宽连字符、不间断空格
        .replace(/\s+/g, '') // 移除所有空白字符
        .trim();
    };

    // 构建清洗后的表头映射
    const firstRow = rawData[0];
    const cleanedFirstRow: Record<string, any> = {};
    for (const key of Object.keys(firstRow)) {
      cleanedFirstRow[cleanString(key)] = firstRow[key];
    }

    // 定义必需字段（不包含岗位名称，因为可能旧Excel没有）
    const requiredHeaders = [
      '工号',
      '姓名',
      '性别',
      '入职日期',
      '在离职状态',
      '七级单位',
    ];
    const missingHeaders = requiredHeaders.filter(
      (h) => !(h in cleanedFirstRow),
    );
    if (missingHeaders.length) {
      return ApiRes.error(
        400,
        `Excel 表头缺少必要字段：${missingHeaders.join(', ')}。清洗后的表头为：${Object.keys(cleanedFirstRow).join(', ')}`,
      );
    }

    // 状态映射（中文 -> 英文代码）
    const statusMap: Record<string, string> = {
      在职: 'active',
      离职: 'inactive',
      试用期: 'probation',
      停薪留职: 'suspended',
    };

    const rows: ImportRow[] = [];
    for (const row of rawData) {
      // 清洗当前行的键
      const cleanedRow: Record<string, any> = {};
      for (const key of Object.keys(row)) {
        cleanedRow[cleanString(key)] = row[key];
      }

      // 跳过全空行
      if (Object.values(cleanedRow).every((v) => !v || v === '')) continue;

      // 解析入职日期
      let entryDateStr = '';
      const rawDate = cleanedRow['入职日期'];
      if (rawDate) {
        if (typeof rawDate === 'number') {
          const date = xlsx.SSF.parse_date_code(rawDate);
          entryDateStr = `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
        } else {
          const parsed = new Date(rawDate);
          entryDateStr = isNaN(parsed.getTime())
            ? rawDate.toString().trim()
            : parsed.toISOString().slice(0, 10);
        }
      }

      // 映射状态
      const rawStatus = (cleanedRow['在离职状态'] || '').toString().trim();
      const mappedStatus = statusMap[rawStatus] || rawStatus;

      // 读取岗位名称（如果列不存在则为 null）
      const rawPosition = cleanedRow['岗位名称'] ?? null;
      const position = rawPosition ? rawPosition.toString().trim() : null;

      rows.push({
        employeeId: (cleanedRow['工号'] || '').toString().trim(),
        name: (cleanedRow['姓名'] || '').toString().trim(),
        gender: (cleanedRow['性别'] || '').toString().trim(),
        entryDate: entryDateStr,
        status: mappedStatus,
        center: (cleanedRow['七级单位'] || '').toString().trim(),
        selectionTag: null,
        position, // 新增字段
      });
    }

    if (rows.length === 0) {
      return ApiRes.error(400, '无有效数据行');
    }

    const result = await this.commandBus.execute<
      ImportNewStudentEntryCommand,
      { success: number; errors: string[] }
    >(new ImportNewStudentEntryCommand(rows));

    return ApiRes.success(result);
  }
}
