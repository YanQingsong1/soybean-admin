import { ICommand } from '@nestjs/cqrs';

export class UserAssignRoleCommand implements ICommand {
  constructor(
    readonly userId: string,
    readonly roleIds: string[],
  ) {}
}
