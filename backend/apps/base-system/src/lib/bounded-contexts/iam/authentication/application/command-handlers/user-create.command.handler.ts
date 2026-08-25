import { BadRequestException, Inject } from '@nestjs/common';
import { CommandHandler, EventPublisher, ICommandHandler } from '@nestjs/cqrs';
import { Status } from '@prisma/client';

import { Password } from '@app/base-system/lib/bounded-contexts/iam/authentication/domain/password.value-object';

import { UlidGenerator } from '@lib/utils/id.util';

import { UserCreateCommand } from '../../commands/user-create.command';
import { UserReadRepoPortToken, UserWriteRepoPortToken } from '../../constants';
import { User } from '../../domain/user';
import { UserCreateProperties } from '../../domain/user.read.model';
import { UserReadRepoPort } from '../../ports/user.read.repo-port';
import { UserWriteRepoPort } from '../../ports/user.write.repo-port';

@CommandHandler(UserCreateCommand)
export class UserCreateHandler
  implements ICommandHandler<UserCreateCommand, string>
{
  constructor(private readonly publisher: EventPublisher) {}
  @Inject(UserWriteRepoPortToken)
  private readonly userWriteRepository: UserWriteRepoPort;
  @Inject(UserReadRepoPortToken)
  private readonly userReadRepoPort: UserReadRepoPort;

  async execute(command: UserCreateCommand): Promise<string> {
    const existingUser = await this.userReadRepoPort.getUserByUsername(
      command.username,
    );

    if (existingUser) {
      throw new BadRequestException(
        `A user with code ${command.username} already exists.`,
      );
    }

    const hashedPassword = await Password.hash(command.password);
    // provinces 空时：自动使用 [province] 作为用户唯一权限
    const actualProvinces: string[] =
      Array.isArray(command.provinces) && command.provinces.length > 0
        ? Array.from(new Set(command.provinces))
        : [command.province || 'henan'];
    const activeProvince =
      actualProvinces.includes(command.province)
        ? command.province
        : actualProvinces[0];

    const userId = UlidGenerator.generate();
    const userCreateProperties: UserCreateProperties = {
      id: userId,
      username: command.username,
      nickName: command.nickName,
      password: hashedPassword.getValue(),
      domain: command.domain,
      province: activeProvince,
      status: Status.ENABLED,
      avatar: command.avatar,
      email: command.email,
      phoneNumber: command.phoneNumber,
      createdAt: new Date(),
      createdBy: command.uid,
    };

    const user = new User(userCreateProperties);
    await this.userWriteRepository.save(user);
    // save 成功后，写 sys_user_province 多对多关联
    await this.userWriteRepository.assignProvinces(user.id, actualProvinces);
    await user.created();
    this.publisher.mergeObjectContext(user);
    user.commit();

    return userId;
  }
}
