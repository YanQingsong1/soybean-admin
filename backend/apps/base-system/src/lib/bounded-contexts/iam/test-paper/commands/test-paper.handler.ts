import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import {
  CreateTestPaperCommand,
  DeleteTestPaperCommand,
  UpdateTestPaperCommand,
} from './test-paper.command';

/** 计算试卷总分 */
function sumScore(questions: { score: number }[]): number {
  return questions.reduce((acc, q) => acc + (Number(q.score) || 0), 0);
}

@CommandHandler(CreateTestPaperCommand)
export class CreateTestPaperHandler
  implements ICommandHandler<CreateTestPaperCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateTestPaperCommand) {
    const { name, description, duration, passScore, questions, creatorId } =
      command;
    const totalScore = sumScore(questions);
    return this.prisma.testPaper.create({
      data: {
        name,
        description: description ?? undefined,
        duration,
        passScore,
        totalScore,
        creatorId: creatorId ?? undefined,
        status: 'draft',
        questions: {
          create: questions.map((q, idx) => ({
            questionId: q.questionId,
            score: q.score,
            sortOrder: idx,
          })),
        },
      },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });
  }
}

@CommandHandler(UpdateTestPaperCommand)
export class UpdateTestPaperHandler
  implements ICommandHandler<UpdateTestPaperCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: UpdateTestPaperCommand) {
    const {
      id,
      name,
      description,
      duration,
      passScore,
      status,
      questions,
    } = command;
    const totalScore = questions !== undefined ? sumScore(questions) : undefined;
    const data: any = {
      name,
      description: description ?? undefined,
      duration,
      passScore,
      status,
    };
    // 只有显式传了 questions 才重建题目关联(不传则保留原有题目与总分)
    if (questions !== undefined && Array.isArray(questions)) {
      data.totalScore = totalScore;
      data.questions = {
        deleteMany: {},
        create: questions.map((q, idx) => ({
          questionId: q.questionId,
          score: q.score,
          sortOrder: idx,
        })),
      };
    }
    return this.prisma.testPaper.update({
      where: { id },
      data,
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });
  }
}

@CommandHandler(DeleteTestPaperCommand)
export class DeleteTestPaperHandler
  implements ICommandHandler<DeleteTestPaperCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteTestPaperCommand) {
    // 级联删除试卷-题目关联; 考试记录保留(历史)
    return this.prisma.testPaper.delete({ where: { id: command.id } });
  }
}
