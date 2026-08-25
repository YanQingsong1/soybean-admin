import { Status } from '@prisma/client';
import { ICommand } from '@nestjs/cqrs';

export class UserUpdateCommand implements ICommand {
  constructor(
    readonly id: string,
    readonly username: string,
    readonly nickName: string,
    /** 当前激活省区 */
    readonly province: string,
    /** 用户拥有的所有省区权限编码（多对多）。若为空数组，保持原来的不变更。 */
    readonly provinces: string[],
    readonly avatar: string | null,
    readonly email: string | null,
    readonly phoneNumber: string | null,
    readonly uid: string,
    /** 用户状态 */
    readonly status?: Status,
  ) {}
}

