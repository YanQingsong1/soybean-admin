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

import {
  CreateTestPaperCommand,
  DeleteTestPaperCommand,
  UpdateTestPaperCommand,
} from '@app/base-system/lib/bounded-contexts/iam/test-paper/commands/test-paper.command';
import {
  GetTestPaperDetailQuery,
  PageTestPapersQuery,
} from '@app/base-system/lib/bounded-contexts/iam/test-paper/queries/test-paper.query';

import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import {
  CreateTestPaperDto,
  PageTestPapersDto,
  UpdateTestPaperDto,
} from '../dto/test-paper.dto';

@ApiTags('试卷管理(组卷)')
@Controller('test-paper')
export class TestPaperController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询试卷' })
  async page(@Query() dto: PageTestPapersDto) {
    const result = await this.queryBus.execute<
      PageTestPapersQuery,
      PaginationResult<any>
    >(
      new PageTestPapersQuery(
        dto.current,
        dto.size,
        dto.name,
        dto.status,
      ),
    );
    return ApiRes.success(result);
  }

  @Get(':id')
  @ApiOperation({ summary: '试卷详情(含题目与标准答案)' })
  async detail(@Param('id') id: number) {
    const result = await this.queryBus.execute(new GetTestPaperDetailQuery(id));
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: '新增试卷(组卷)' })
  async create(@Body() dto: CreateTestPaperDto) {
    const questions = dto.questions
      ? dto.questions.map((q) => ({ questionId: q.questionId, score: q.score }))
      : [];
    const result = await this.commandBus.execute(
      new CreateTestPaperCommand(
        dto.name,
        dto.description ?? null,
        dto.duration,
        dto.passScore,
        questions,
        null,
      ),
    );
    return ApiRes.success(result);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新试卷' })
  async update(@Param('id') id: number, @Body() dto: UpdateTestPaperDto) {
    // 不传 questions 时保留原有题目关联(用于只改基本信息)
    // 显式传了 questions(即使是空数组)才重建题目关联
    const questions = dto.questions
      ? dto.questions.map((q) => ({ questionId: q.questionId, score: q.score }))
      : undefined;
    const result = await this.commandBus.execute(
      new UpdateTestPaperCommand(
        id,
        dto.name,
        dto.description ?? null,
        dto.duration,
        dto.passScore,
        dto.status ?? 'draft',
        questions,
      ),
    );
    return ApiRes.success(result);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除试卷' })
  async remove(@Param('id') id: number) {
    const result = await this.commandBus.execute(
      new DeleteTestPaperCommand(id),
    );
    return ApiRes.success(result);
  }
}
