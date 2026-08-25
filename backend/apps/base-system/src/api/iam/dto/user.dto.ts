import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { Status } from '@prisma/client';

export class UserCreateDto {
  @ApiProperty({ required: true })
  @IsString({ message: 'username must be a string' })
  @IsNotEmpty({ message: 'username cannot be empty' })
  @MinLength(6)
  username: string;

  @ApiProperty({ required: true })
  @IsString({ message: 'password must be a string' })
  @IsNotEmpty({ message: 'password cannot be empty' })
  @MinLength(6)
  password: string;

  @ApiProperty({ required: true })
  @IsString({ message: 'domain must be a string' })
  @IsNotEmpty({ message: 'domain cannot be empty' })
  domain: string;

  @ApiProperty({
    required: false,
    description: '当前激活省区编码；若未传则使用 provinces[0]，否则默认 henan',
  })
  @IsOptional()
  @IsString({ message: 'province must be a string' })
  province?: string;

  @ApiProperty({
    required: false,
    type: [String],
    description: '用户拥有的省区权限列表（多对多）；空数组/不传时自动降级为 [province] 单省区',
    example: ['henan', 'shandong', 'jiangsu'],
  })
  @IsOptional()
  @IsArray({ message: 'provinces must be an array of strings' })
  @IsString({ each: true, message: 'provinces item must be a string' })
  provinces?: string[];

  @ApiProperty({ required: true })
  @IsString({ message: 'nickName must be a string' })
  @IsNotEmpty({ message: 'nickName cannot be empty' })
  nickName: string;

  @ApiProperty({ type: 'string', required: false, nullable: true })
  @IsOptional()
  @IsString({ message: 'avatar must be a string or null' })
  @Type(() => String)
  avatar: string | null;

  @ApiProperty({ type: 'string', required: false, nullable: true })
  @IsOptional()
  @IsString({ message: 'email must be a string or null' })
  @Type(() => String)
  email: string | null;

  @ApiProperty({ type: 'string', required: false, nullable: true })
  @IsOptional()
  @IsString({ message: 'phoneNumber must be a string or null' })
  @Type(() => String)
  phoneNumber: string | null;

  @ApiProperty({
    required: false,
    enum: Status,
    description: 'User status',
    default: Status.ENABLED,
  })
  @IsOptional()
  @IsEnum(Status, { message: 'status must be ENABLED or DISABLED' })
  status?: Status;
}

export class UserUpdateDto extends OmitType(UserCreateDto, ['password', 'domain']) {
  @ApiProperty({ required: true })
  @IsString({ message: 'id must be a string' })
  @IsNotEmpty({ message: 'id cannot be empty' })
  id: string;
}

