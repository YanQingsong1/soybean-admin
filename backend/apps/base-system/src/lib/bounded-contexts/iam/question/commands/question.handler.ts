import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import {
  CreateQuestionCommand,
  DeleteQuestionCommand,
  UpdateQuestionCommand,
} from './question.command';

@CommandHandler(CreateQuestionCommand)
export class CreateQuestionHandler
  implements ICommandHandler<CreateQuestionCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateQuestionCommand) {
    const {
      type,
      content,
      options,
      answer,
      difficulty,
      category,
      score,
      analysis,
      creatorId,
    } = command;
    if (answer === undefined || answer === null) {
      throw new Error('题目标案(answer)必填');
    }
    return this.prisma.question.create({
      data: {
        type,
        content,
        options: options ?? undefined,
        answer,
        difficulty: difficulty ?? undefined,
        category: category ?? undefined,
        score,
        analysis: analysis ?? undefined,
        creatorId: creatorId ?? undefined,
      },
    });
  }
}

@CommandHandler(UpdateQuestionCommand)
export class UpdateQuestionHandler
  implements ICommandHandler<UpdateQuestionCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: UpdateQuestionCommand) {
    const {
      id,
      type,
      content,
      options,
      answer,
      difficulty,
      category,
      score,
      analysis,
    } = command;
    if (answer === undefined || answer === null) {
      throw new Error('题目标案(answer)必填');
    }
    return this.prisma.question.update({
      where: { id },
      data: {
        type,
        content,
        options: options ?? undefined,
        answer,
        difficulty: difficulty ?? undefined,
        category: category ?? undefined,
        score,
        analysis: analysis ?? undefined,
      },
    });
  }
}

@CommandHandler(DeleteQuestionCommand)
export class DeleteQuestionHandler
  implements ICommandHandler<DeleteQuestionCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteQuestionCommand) {
    return this.prisma.question.delete({ where: { id: command.id } });
  }
}
