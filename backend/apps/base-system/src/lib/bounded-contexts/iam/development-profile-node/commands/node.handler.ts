import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { CreateNodeCommand, DeleteNodeCommand, UpdateNodeCommand } from './node.command';

@CommandHandler(CreateNodeCommand)
export class CreateNodeHandler implements ICommandHandler<CreateNodeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateNodeCommand) {
    const { profileId, nodeType, title, sortOrder, nodeData } = command;
    return this.prisma.developmentProfileNode.create({
      data: { profileId, nodeType, title, sortOrder, nodeData },
    });
  }
}

@CommandHandler(UpdateNodeCommand)
export class UpdateNodeHandler implements ICommandHandler<UpdateNodeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: UpdateNodeCommand) {
    const { id, title, sortOrder, nodeData } = command;
    return this.prisma.developmentProfileNode.update({
      where: { id },
      data: { title, sortOrder, nodeData },
    });
  }
}

@CommandHandler(DeleteNodeCommand)
export class DeleteNodeHandler implements ICommandHandler<DeleteNodeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteNodeCommand) {
    return this.prisma.developmentProfileNode.delete({
      where: { id: command.id },
    });
  }
}