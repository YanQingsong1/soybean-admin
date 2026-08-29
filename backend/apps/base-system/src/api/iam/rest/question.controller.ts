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
  CreateQuestionCommand,
  DeleteQuestionCommand,
  UpdateQuestionCommand,
} from '@app/base-system/lib/bounded-contexts/iam/question/commands/question.command';
import { PageQuestionsQuery } from '@app/base-system/lib/bounded-contexts/iam/question/queries/question.query';

import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import {
  CreateQuestionDto,
  PageQuestionsDto,
  UpdateQuestionDto,
} from '../dto/question.dto';

/** 统一解析 JSON 字段: 前端可能传字符串(JSON文本)或已解析对象 */
function parseJsonField(fieldName: string, value: any): any {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch (e: any) {
    throw new Error(`${fieldName} JSON格式错误: ${e.message}`);
  }
}

@ApiTags('题库管理')
@Controller('question')
export class QuestionController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: '分页查询题目' })
  async page(@Query() dto: PageQuestionsDto) {
    const query = new PageQuestionsQuery(
      dto.current,
      dto.size,
      dto.type,
      dto.category,
      dto.difficulty,
      dto.keyword,
    );
    const result = await this.queryBus.execute<
      PageQuestionsQuery,
      PaginationResult<any>
    >(query);
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: '新增题目' })
  async create(@Body() dto: CreateQuestionDto) {
    const options = parseJsonField('options', dto.options);
    const answer = parseJsonField('answer', dto.answer);
    if (answer === undefined || answer === null) {
      return ApiRes.error(400, '题目标案(answer)必填');
    }
    const result = await this.commandBus.execute(
      new CreateQuestionCommand(
        dto.type,
        dto.content,
        options ?? null,
        answer,
        dto.difficulty ?? null,
        dto.category ?? null,
        dto.score ?? 1,
        dto.analysis ?? null,
        null,
      ),
    );
    return ApiRes.success(result);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新题目' })
  async update(@Param('id') id: number, @Body() dto: UpdateQuestionDto) {
    const options = parseJsonField('options', dto.options);
    const answer = parseJsonField('answer', dto.answer);
    if (answer === undefined || answer === null) {
      return ApiRes.error(400, '题目标案(answer)必填');
    }
    const result = await this.commandBus.execute(
      new UpdateQuestionCommand(
        id,
        dto.type,
        dto.content,
        options ?? null,
        answer,
        dto.difficulty ?? null,
        dto.category ?? null,
        dto.score ?? 1,
        dto.analysis ?? null,
      ),
    );
    return ApiRes.success(result);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除题目' })
  async remove(@Param('id') id: number) {
    const result = await this.commandBus.execute(
      new DeleteQuestionCommand(id),
    );
    return ApiRes.success(result);
  }
}
