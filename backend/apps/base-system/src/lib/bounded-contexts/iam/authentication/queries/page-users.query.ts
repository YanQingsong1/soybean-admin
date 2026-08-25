import { IQuery } from '@nestjs/cqrs';
import { Status } from '@prisma/client';

import { PaginationParams } from '@lib/shared/prisma/pagination';

export class PageUsersQuery extends PaginationParams implements IQuery {
  readonly username?: string;
  readonly nickName?: string;
  readonly status?: Status;
  /** 省区权限过滤：用户必须拥有该省区（多对多匹配，含激活省区兼容） */
  readonly province?: string;
  constructor(options: PageUsersQuery) {
    super(options.current, options.size);
    Object.assign(this, options);
  }
}
