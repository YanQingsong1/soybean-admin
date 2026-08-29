import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomBytes } from 'crypto';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { gradeQuestion } from '../grading.util';
import {
  CreateExamRecordCommand,
  SubmitExamCommand,
} from './exam.command';

@CommandHandler(CreateExamRecordCommand)
export class CreateExamRecordHandler
  implements ICommandHandler<CreateExamRecordCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateExamRecordCommand) {
    const { testPaperId, studentUserId, studentName, profileNodeId } = command;
    // 一次性 token: 32 字节 hex
    const token = randomBytes(32).toString('hex');
    return this.prisma.examRecord.create({
      data: {
        testPaperId,
        studentUserId,
        studentName,
        profileNodeId: profileNodeId ?? undefined,
        token,
        status: 'in_progress',
      },
      include: { testPaper: { select: { name: true, duration: true } } },
    });
  }
}

@CommandHandler(SubmitExamCommand)
export class SubmitExamHandler implements ICommandHandler<SubmitExamCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: SubmitExamCommand) {
    const { token, answers } = command;

    // 1. 校验考试记录
    const examRecord = await this.prisma.examRecord.findFirst({
      where: { token },
      include: { testPaper: true },
    });
    if (!examRecord) {
      return { ok: false, message: '考试链接无效' };
    }
    if (examRecord.status === 'submitted') {
      return { ok: false, message: '该考试已交卷, 不可重复提交' };
    }

    // 2. 取试卷所有题目(含标准答案与本卷分值)
    const paperQuestions = await this.prisma.testPaperQuestion.findMany({
      where: { testPaperId: examRecord.testPaperId },
      orderBy: { sortOrder: 'asc' },
      include: { question: true },
    });

    // 学员答案按 questionId 索引
    const answerMap = new Map<number, any>();
    for (const a of answers ?? []) {
      answerMap.set(a.questionId, a.answer);
    }

    // 3. 逐题自动判分
    let totalScore = 0;
    const answerRows = paperQuestions.map((pq) => {
      const userAnswer = answerMap.get(pq.questionId) ?? null;
      const { isCorrect, score } = gradeQuestion(
        pq.question.type,
        pq.question.answer,
        userAnswer,
        pq.score,
      );
      if (isCorrect) totalScore += score;
      return {
        examRecordId: examRecord.id,
        questionId: pq.questionId,
        answer: userAnswer,
        isCorrect,
        score,
      };
    });

    const paperName = examRecord.testPaper.name;
    const totalFullScore = paperQuestions.reduce(
      (acc, q) => acc + q.score,
      0,
    );

    // 4. 事务: 写答案 + 更新记录 + 回填发展档案节点
    await this.prisma.$transaction(async (tx) => {
      // 清理可能存在的旧答案(防重复)
      await tx.examAnswer.deleteMany({ where: { examRecordId: examRecord.id } });
      await tx.examAnswer.createMany({ data: answerRows });
      await tx.examRecord.update({
        where: { id: examRecord.id },
        data: {
          status: 'submitted',
          score: totalScore,
          submittedAt: new Date(),
        },
      });

      // 回填发展档案节点
      if (examRecord.profileNodeId) {
        // 既有流程: 管理员预绑定节点, 成绩追加到 nodeData.scores
        const node = await tx.developmentProfileNode.findUnique({
          where: { id: examRecord.profileNodeId },
        });
        if (node) {
          const nodeData: any = node.nodeData ?? {};
          const scores: any[] = Array.isArray(nodeData.scores)
            ? nodeData.scores
            : [];
          // 追加本次成绩
          scores.push({ name: paperName, score: totalScore });
          nodeData.scores = scores;
          await tx.developmentProfileNode.update({
            where: { id: examRecord.profileNodeId },
            data: { nodeData },
          });
        }
      } else if (examRecord.profileId && examRecord.nodeType) {
        // 新流程: 开放下发, 学员自助验证身份, 提交后在档案末尾新建节点
        const titleMap: Record<string, string> = {
          rotation_exam: '轮岗考试',
          fixation_exam: '定岗考试',
        };
        const maxSort = await tx.developmentProfileNode.aggregate({
          where: { profileId: examRecord.profileId },
          _max: { sortOrder: true },
        });
        const sortOrder = (maxSort._max.sortOrder ?? -1) + 1;
        const newNode = await tx.developmentProfileNode.create({
          data: {
            profileId: examRecord.profileId,
            nodeType: examRecord.nodeType,
            title: titleMap[examRecord.nodeType] || '考试',
            sortOrder,
            nodeData: { scores: [{ name: paperName, score: totalScore }] },
          },
        });
        // 回填 profileNodeId 便于后续查询
        await tx.examRecord.update({
          where: { id: examRecord.id },
          data: { profileNodeId: newNode.id },
        });
      }
    });

    return {
      ok: true,
      examRecordId: examRecord.id,
      score: totalScore,
      totalScore: totalFullScore,
      passScore: examRecord.testPaper.passScore,
      passed: totalScore >= examRecord.testPaper.passScore,
    };
  }
}
