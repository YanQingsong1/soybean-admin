import { ApiProperty } from '@nestjs/swagger';
import { Status } from '@prisma/client';

import { UpdateAuditInfo } from '@lib/shared/prisma/db.constant';
import { CreationAuditInfoProperties } from '@lib/typings/global';

export type UserEssentialProperties = Readonly<
  Required<{
    id: string;
    username: string;
    domain: string;
    /** 当前激活省区编码（sys_user.province） */
    province: string;
    nickName: string;
    status: Status;
  }>
>;

export type UserOptionalProperties = Readonly<
  Partial<{
    password: string;
    avatar: string | null;
    email: string | null;
    phoneNumber: string | null;
    /** 当前激活省区编码（province 的别名，便于前端统一命名） */
    activeProvince: string;
    /** 拥有的省区权限（多对多） */
    provinces: string[];
    /** 用户角色列表（含 id, name, code） */
    roles: { id: string; name: string; code: string }[];
  }>
>;

export type UserProperties = UserEssentialProperties &
  Required<Omit<UserOptionalProperties, 'activeProvince' | 'provinces' | 'roles'>> &
  Pick<UserOptionalProperties, 'activeProvince' | 'provinces' | 'roles'>;

export type UserCreateProperties = UserProperties & CreationAuditInfoProperties;

export type UserUpdateProperties = Omit<
  UserProperties,
  'username' | 'password' | 'domain'
> &
  CreationAuditInfoProperties;

export class UserReadModel extends UpdateAuditInfo {
  @ApiProperty({ description: 'The unique identifier of the user' })
  id: string;

  @ApiProperty({ description: 'Username of the user' })
  username: string;

  @ApiProperty({ description: 'Domain associated with the user' })
  domain: string;

  @ApiProperty({ description: 'Province code of the user' })
  province: string;

  @ApiProperty({ description: 'Nickname of the user' })
  nickName: string;

  @ApiProperty({
    description: 'Current status of the user',
    enum: Object.values(Status),
  })
  status: Status;

  @ApiProperty({ description: 'Avatar URL of the user', nullable: true })
  avatar: string | null;

  @ApiProperty({ description: 'Email address of the user', nullable: true })
  email: string | null;

  @ApiProperty({ description: 'Phone number of the user', nullable: true })
  phoneNumber: string | null;

  @ApiProperty({ description: 'Active province code (same as province but aliased)', required: false })
  activeProvince?: string;

  @ApiProperty({ description: 'Province codes this user is allowed to access', type: [String], required: false })
  provinces?: string[];

  @ApiProperty({ description: 'User roles', type: [Object], required: false })
  roles?: { id: string; name: string; code: string }[];
}
