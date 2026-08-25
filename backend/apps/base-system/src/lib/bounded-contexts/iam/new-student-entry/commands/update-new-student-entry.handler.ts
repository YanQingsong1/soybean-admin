import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { UpdateNewStudentEntryCommand } from './update-new-student-entry.command';

@CommandHandler(UpdateNewStudentEntryCommand)
export class UpdateNewStudentEntryHandler
  implements ICommandHandler<UpdateNewStudentEntryCommand, void>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: UpdateNewStudentEntryCommand): Promise<void> {
    const data: any = {};
    if (command.name !== undefined) data.name = command.name;
    if (command.gender !== undefined) data.gender = command.gender;
    if (command.entryDate !== undefined)
      data.entryDate = new Date(command.entryDate);
    if (command.status !== undefined) data.status = command.status;
    if (command.center !== undefined) data.center = command.center;
    if (command.selectionTag !== undefined)
      data.selectionTag = command.selectionTag;
    if (command.position !== undefined) data.position = command.position;

    await this.prisma.newStudentEntry.update({
      where: { id: command.id },
      data,
    });
  }
}
