import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { DeleteEmployeesCommand } from './delete-employees.command';

@CommandHandler(DeleteEmployeesCommand)
export class DeleteEmployeesHandler
  implements ICommandHandler<DeleteEmployeesCommand>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(command: DeleteEmployeesCommand) {
    const { count } = await this.prisma.employee.deleteMany({
      where: { id: { in: command.ids } },
    });
    return { deleted: count };
  }
}
