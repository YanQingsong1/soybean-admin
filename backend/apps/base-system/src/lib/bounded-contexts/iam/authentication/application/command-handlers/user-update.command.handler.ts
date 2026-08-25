import { BadRequestException, Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Status } from '@prisma/client';

import { UserUpdateCommand } from '../../commands/user-update.command';
import { UserReadRepoPortToken, UserWriteRepoPortToken } from '../../constants';
import { User } from '../../domain/user';
import { UserUpdateProperties } from '../../domain/user.read.model';
import { UserReadRepoPort } from '../../ports/user.read.repo-port';
import { UserWriteRepoPort } from '../../ports/user.write.repo-port';

@CommandHandler(UserUpdateCommand)
export class UserUpdateHandler
  implements ICommandHandler<UserUpdateCommand, void>
{
  @Inject(UserWriteRepoPortToken)
  private readonly userWriteRepository: UserWriteRepoPort;
  @Inject(UserReadRepoPortToken)
  private readonly userReadRepoPort: UserReadRepoPort;

  async execute(command: UserUpdateCommand) {
    const existingUser = await this.userReadRepoPort.getUserByUsername(
      command.username,
    );

    if (existingUser && existingUser.id !== command.id) {
      throw new BadRequestException(
        `A user with account ${command.username} already exists.`,
      );
    }
    // 拿原用户记录：provinces 未变更时保留原来的激活省区
    const currentUser = existingUser && existingUser.id === command.id
      ? existingUser
      : await this.userReadRepoPort.findUserById(command.id);

    const actualProvinces: string[] = Array.isArray(command.provinces)
      ? Array.from(new Set(command.provinces))
      : [];
    // 激活省区合法性：
    //  - 有新分配 → 激活 = 第一项（移除了"默认激活省区"字段后统一行为）
    //  - 没变更分配 → 保持 DB 里 sys_user.province（即 header / switch-province 切过的值）；最后兜底 henan
    let activeProvince: string;
    if (actualProvinces.length > 0) {
      activeProvince = actualProvinces[0];
    } else if (currentUser?.province) {
      const userProvinces = await this.userReadRepoPort.findProvincesByUserId(command.id);
      const allowed = userProvinces.length > 0 ? userProvinces : [currentUser.province];
      activeProvince = allowed.includes(currentUser.province)
        ? currentUser.province
        : allowed[0] || command.province || 'henan';
    } else {
      activeProvince = command.province || 'henan';
    }

    const userUpdateProperties: UserUpdateProperties = {
      id: command.id,
      nickName: command.nickName,
      province: activeProvince,
      status: command.status ?? Status.ENABLED,
      avatar: command.avatar,
      email: command.email,
      phoneNumber: command.phoneNumber,
      createdAt: new Date(),
      createdBy: command.uid,
    };

    const user = new User(userUpdateProperties);
    await this.userWriteRepository.update(user);
    // provinces 空：不变更分配；有值：重写入 sys_user_province
    if (actualProvinces.length > 0) {
      await this.userWriteRepository.assignProvinces(command.id, actualProvinces);
    }
  }
}
