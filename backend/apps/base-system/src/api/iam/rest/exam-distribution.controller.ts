import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '@lib/infra/decorators/public.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';

import { CreateExamDistributionDto, VerifyDistributeDto } from '../dto/exam-distribution.dto';
import {
  CreateExamDistributionCommand,
  VerifyDistributeCommand,
} from '@app/base-system/lib/bounded-contexts/iam/exam/commands/exam-distribution.command';

@ApiTags('考试下发(开放链接)')
@Controller('exam-distribute')
export class ExamDistributionController {
  constructor(private readonly commandBus: CommandBus) {}

  /** 管理端下发考试: 生成可复用的下发链接 */
  @Post()
  @ApiOperation({ summary: '下发考试(生成可复用链接)' })
  async create(@Body() dto: CreateExamDistributionDto) {
    const result = await this.commandBus.execute(
      new CreateExamDistributionCommand(dto.testPaperId, dto.nodeType),
    );
    return ApiRes.success(result);
  }

  /** 学员凭下发 token + 姓名 + 工号 验证身份(免登录), 返回一次性考试 token */
  @Public()
  @Get('verify')
  @ApiOperation({ summary: '学员自助: 凭下发链接+姓名+工号验证身份' })
  async verify(@Query() dto: VerifyDistributeDto) {
    const result = await this.commandBus.execute(
      new VerifyDistributeCommand(dto.token, dto.name, dto.employeeId),
    );
    return ApiRes.success(result);
  }
}
