import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { DeleteNewStudentEntryCommand } from './delete-new-student-entry.command';

@CommandHandler(DeleteNewStudentEntryCommand)
export class DeleteNewStudentEntryHandler
  implements ICommandHandler<DeleteNewStudentEntryCommand, void>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteNewStudentEntryCommand): Promise<void> {
    await this.prisma.newStudentEntry.delete({
      where: { id: command.id },
    });
  }
}
