import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { DeleteEmployeeCommand } from './delete-employee.command';

@CommandHandler(DeleteEmployeeCommand)
export class DeleteEmployeeHandler implements ICommandHandler<DeleteEmployeeCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteEmployeeCommand) {
    return this.prisma.employee.delete({ where: { id: command.id } });
  }
}
