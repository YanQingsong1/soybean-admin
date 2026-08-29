import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import {
  GetExamResultQuery,
  PageExamRecordsQuery,
  StartExamByTokenQuery,
} from '../commands/exam.command';

/** 学员凭 token 开始考试: 返回试卷信息与题目(不含标准答案/解析) */
@QueryHandler(StartExamByTokenQuery)
export class StartExamByTokenHandler implements IQueryHandler<
  StartExamByTokenQuery,
  any
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: StartExamByTokenQuery): Promise<any> {
    const record = await this.prisma.examRecord.findFirst({
      where: { token: query.token },
      include: {
        testPaper: {
          include: {
            questions: {
              orderBy: { sortOrder: 'asc' },
              include: { question: true },
            },
          },
        },
      },
    });
    if (!record) return { ok: false, message: '考试链接无效' };
    if (record.status === 'submitted') {
      return { ok: false, message: '该考试已交卷' };
    }

    // 隐藏标准答案与解析
    const questions = record.testPaper.questions.map((pq) => ({
      questionId: pq.questionId,
      sortOrder: pq.sortOrder,
      score: pq.score,
      type: pq.question.type,
      content: pq.question.content,
      options: pq.question.options,
    }));

    return {
      ok: true,
      examRecordId: record.id,
      paperName: record.testPaper.name,
      duration: record.testPaper.duration,
      totalScore: record.testPaper.totalScore,
      studentName: record.studentName,
      startedAt: record.startedAt,
      questions,
    };
  }
}

/** 查询考试成绩与答题明细(含标准答案, 供管理端/学员查看结果) */
@QueryHandler(GetExamResultQuery)
export class GetExamResultHandler implements IQueryHandler<
  GetExamResultQuery,
  any
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetExamResultQuery): Promise<any> {
    const record = await this.prisma.examRecord.findUnique({
      where: { id: query.examRecordId },
      include: {
        testPaper: true,
        answers: {
          include: { question: true },
          orderBy: { questionId: 'asc' },
        },
      },
    });
    if (!record) return null;
    return {
      examRecordId: record.id,
      paperName: record.testPaper.name,
      studentName: record.studentName,
      studentUserId: record.studentUserId,
      score: record.score,
      totalScore: record.testPaper.totalScore,
      passScore: record.testPaper.passScore,
      passed: record.score >= record.testPaper.passScore,
      status: record.status,
      startedAt: record.startedAt,
      submittedAt: record.submittedAt,
      profileNodeId: record.profileNodeId,
      answers: record.answers.map((a) => ({
        questionId: a.questionId,
        type: a.question.type,
        content: a.question.content,
        options: a.question.options,
        standardAnswer: a.question.answer,
        userAnswer: a.answer,
        isCorrect: a.isCorrect,
        score: a.score,
        fullScore: a.question.score,
        analysis: a.question.analysis,
      })),
    };
  }
}

/** 分页查询考试记录 */
@QueryHandler(PageExamRecordsQuery)
export class PageExamRecordsHandler implements IQueryHandler<
  PageExamRecordsQuery,
  PaginationResult<any>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: PageExamRecordsQuery): Promise<PaginationResult<any>> {
    const { current, size, testPaperId, studentUserId, profileNodeId } = query;
    const where: any = {};
    if (testPaperId) where.testPaperId = testPaperId;
    if (studentUserId) where.studentUserId = studentUserId;
    if (profileNodeId) where.profileNodeId = profileNodeId;

    const [total, records] = await Promise.all([
      this.prisma.examRecord.count({ where }),
      this.prisma.examRecord.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (current - 1) * size,
        take: size,
        include: {
          testPaper: { select: { name: true, totalScore: true, passScore: true } },
        },
      }),
    ]);
    return { records, total, current, size };
  }
}
