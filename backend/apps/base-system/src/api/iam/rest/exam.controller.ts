import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CreateExamRecordCommand,
  SubmitExamCommand,
} from '@app/base-system/lib/bounded-contexts/iam/exam/commands/exam.command';
import {
  GetExamResultQuery,
  PageExamRecordsQuery,
  StartExamByTokenQuery,
} from '@app/base-system/lib/bounded-contexts/iam/exam/commands/exam.command';

import { Public } from '@lib/infra/decorators/public.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import {
  CreateExamRecordDto,
  PageExamRecordsDto,
  SubmitExamDto,
} from '../dto/exam.dto';

@ApiTags('考试管理')
@Controller('exam')
export class ExamController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  /** 下发考试: 为学员创建考试记录, 返回一次性考试链接 token */
  @Post('record')
  @ApiOperation({ summary: '下发考试(生成考试链接)' })
  async createRecord(@Body() dto: CreateExamRecordDto) {
    const result = await this.commandBus.execute(
      new CreateExamRecordCommand(
        dto.testPaperId,
        dto.studentUserId,
        dto.studentName,
        dto.profileNodeId ?? null,
      ),
    );
    return ApiRes.success(result);
  }

  /** 学员凭 token 开始考试(免登录): 返回题目(不含答案) */
  @Public()
  @Get('start/:token')
  @ApiOperation({ summary: '学员凭 token 开始考试' })
  async start(@Param('token') token: string) {
    const result = await this.queryBus.execute(
      new StartExamByTokenQuery(token),
    );
    return ApiRes.success(result);
  }

  /** 学员交卷(免登录): 自动判分并回填发展档案节点 */
  @Public()
  @Post('submit')
  @ApiOperation({ summary: '学员交卷(自动判分)' })
  async submit(@Body() dto: SubmitExamDto) {
    const result = await this.commandBus.execute(
      new SubmitExamCommand(
        dto.token,
        (dto.answers ?? []).map((a) => ({ questionId: a.questionId, answer: a.answer })),
      ),
    );
    return ApiRes.success(result);
  }

  /** 查询考试成绩与答题明细 */
  @Get('result/:examRecordId')
  @ApiOperation({ summary: '考试成绩与答题明细' })
  async result(@Param('examRecordId') examRecordId: number) {
    const result = await this.queryBus.execute(
      new GetExamResultQuery(examRecordId),
    );
    return ApiRes.success(result);
  }

  /** 分页查询考试记录 */
  @Get('records')
  @ApiOperation({ summary: '分页查询考试记录' })
  async records(@Query() dto: PageExamRecordsDto) {
    const result = await this.queryBus.execute<
      PageExamRecordsQuery,
      PaginationResult<any>
    >(
      new PageExamRecordsQuery(
        dto.current,
        dto.size,
        dto.testPaperId,
        dto.studentUserId,
        dto.profileNodeId,
      ),
    );
    return ApiRes.success(result);
  }
}
