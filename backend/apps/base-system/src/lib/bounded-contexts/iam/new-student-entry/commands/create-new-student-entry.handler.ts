import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { CreateNewStudentEntryCommand } from './create-new-student-entry.command';

@CommandHandler(CreateNewStudentEntryCommand)
export class CreateNewStudentEntryHandler
  implements ICommandHandler<CreateNewStudentEntryCommand, void>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateNewStudentEntryCommand): Promise<void> {
    await this.prisma.newStudentEntry.create({
      data: {
        employeeId: command.employeeId,
        name: command.name,
        gender: command.gender,
        entryDate: new Date(command.entryDate),
        status: command.status,
        center: command.center,
        selectionTag: command.selectionTag,
        position: command.position || null,
      },
    });
  }
}
