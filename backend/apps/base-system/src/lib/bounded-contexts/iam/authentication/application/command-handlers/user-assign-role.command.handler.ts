import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserAssignRoleCommand } from '../../commands/user-assign-role.command';
import { UserReadRepoPortToken, UserWriteRepoPortToken } from '../../constants';
import { UserReadRepoPort } from '../../ports/user.read.repo-port';
import { UserWriteRepoPort } from '../../ports/user.write.repo-port';

@CommandHandler(UserAssignRoleCommand)
export class UserAssignRoleCommandHandler
  implements ICommandHandler<UserAssignRoleCommand, void>
{
  @Inject(UserWriteRepoPortToken)
  private readonly userWriteRepository: UserWriteRepoPort;

  @Inject(UserReadRepoPortToken)
  private readonly userReadRepository: UserReadRepoPort;

  async execute(command: UserAssignRoleCommand) {
    // 验证用户存在
    const user = await this.userReadRepository.findUserById(command.userId);
    if (!user) {
      throw new Error(`User with ID ${command.userId} not found.`);
    }

    // 分配角色
    await this.userWriteRepository.assignRoles(command.userId, command.roleIds);
  }
}
