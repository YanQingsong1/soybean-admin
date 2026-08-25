import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { CreateEmployeeCommand } from './create-employee.command';

@CommandHandler(CreateEmployeeCommand)
export class CreateEmployeeHandler implements ICommandHandler<CreateEmployeeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: CreateEmployeeCommand) {
    return this.prisma.employee.create({
      data: {
        ...command.data,
        entryDate: new Date(command.data.entryDate),
      },
    });
  }
}
