import { IsArray, IsNotEmpty, IsString } from 'class-validator';

export class UserAssignRoleDto {
  @IsString({ message: 'User ID must be a string.' })
  @IsNotEmpty({ message: 'User ID cannot be empty.' })
  userId: string;

  @IsArray({ message: 'Role IDs must be an array.' })
  @IsString({ each: true, message: 'Each role ID must be a string.' })
  roleIds: string[];
}
