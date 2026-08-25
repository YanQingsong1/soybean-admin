import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { UpdateEmployeeCommand } from './update-employee.command';

@CommandHandler(UpdateEmployeeCommand)
export class UpdateEmployeeHandler implements ICommandHandler<UpdateEmployeeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: UpdateEmployeeCommand) {
    const { id, data } = command;
    const updateData: any = { ...data };
    if (data.entryDate) updateData.entryDate = new Date(data.entryDate);
    return this.prisma.employee.update({
      where: { id },
      data: updateData,
    });
  }
}
