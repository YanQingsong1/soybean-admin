import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomBytes } from 'crypto';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { CreateExamDistributionCommand, VerifyDistributeCommand } from './exam-distribution.command';

/** 允许的节点类型 */
const ALLOWED_NODE_TYPES = ['rotation_exam', 'fixation_exam'];

@CommandHandler(CreateExamDistributionCommand)
export class CreateExamDistributionHandler
  implements ICommandHandler<CreateExamDistributionCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateExamDistributionCommand) {
    const { testPaperId, nodeType } = command;
    if (!ALLOWED_NODE_TYPES.includes(nodeType)) {
      return { ok: false, message: '节点类型仅支持: 轮岗考试 / 定岗考试' };
    }
    // 校验试卷存在
    const paper = await this.prisma.testPaper.findUnique({
      where: { id: testPaperId },
      select: { id: true, name: true, status: true },
    });
    if (!paper) {
      return { ok: false, message: '试卷不存在' };
    }
    if (paper.status !== 'published') {
      return { ok: false, message: '仅已发布的试卷可下发' };
    }

    // 可复用的下发 token: 32 字节 hex
    const token = randomBytes(32).toString('hex');
    const created = await this.prisma.examDistribution.create({
      data: { token, testPaperId, nodeType },
    });
    return {
      ok: true,
      id: created.id,
      token: created.token,
      testPaperId,
      nodeType,
      paperName: paper.name,
    };
  }
}

@CommandHandler(VerifyDistributeCommand)
export class VerifyDistributeHandler
  implements ICommandHandler<VerifyDistributeCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: VerifyDistributeCommand) {
    const { distributeToken, name, employeeId } = command;

    // 1. 校验下发批次
    const dist = await this.prisma.examDistribution.findFirst({
      where: { token: distributeToken },
      include: { testPaper: true },
    });
    if (!dist) {
      return { ok: false, message: '考试下发链接无效' };
    }

    // 2. 校验学员档案(姓名 + 工号)
    const profile = await this.prisma.developmentProfile.findFirst({
      where: { name, employeeId },
      select: { id: true, name: true, employeeId: true, center: true },
    });
    if (!profile) {
      return { ok: false, message: '未找到匹配的档案，请确认姓名与工号' };
    }

    // 3. 防止同一学员对同一下发批次重复答题(已存在未交卷/已交卷的记录都拦截)
    const existed = await this.prisma.examRecord.findFirst({
      where: {
        testPaperId: dist.testPaperId,
        studentUserId: employeeId,
        nodeType: dist.nodeType,
        profileId: profile.id,
      },
      select: { id: true, status: true },
    });
    if (existed) {
      return {
        ok: false,
        message:
          existed.status === 'submitted'
            ? '您已完成本次考试，不可重复参加'
            : '您已有一次进行中的考试，请继续完成',
      };
    }

    // 4. 为该学员创建各自的 ExamRecord(一次性考试 token)
    const examToken = randomBytes(32).toString('hex');
    await this.prisma.examRecord.create({
      data: {
        testPaperId: dist.testPaperId,
        studentUserId: employeeId,
        studentName: name,
        profileId: profile.id,
        nodeType: dist.nodeType,
        token: examToken,
        status: 'in_progress',
      },
    });

    return {
      ok: true,
      examToken,
      paperName: dist.testPaper.name,
      studentName: profile.name,
    };
  }
}
