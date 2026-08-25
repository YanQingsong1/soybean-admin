import { ICommand } from '@nestjs/cqrs';

export class UserCreateCommand implements ICommand {
  constructor(
    readonly username: string,
    readonly password: string,
    readonly domain: string,
    /** 当前激活省区（至少 1 条），来自 provinces[0] 或前端单独传 */
    readonly province: string,
    /** 用户拥有的所有省区权限编码（多对多）。如果为空数组，将自动使用 [province] 作为默认值。 */
    readonly provinces: string[],
    readonly nickName: string,
    readonly avatar: string | null,
    readonly email: string | null,
    readonly phoneNumber: string | null,
    readonly uid: string,
  ) {}
}

