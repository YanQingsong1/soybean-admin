import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, IsInt, IsObject } from 'class-validator';

export class CreateNodeDto {
  @ApiProperty({ description: '档案ID' })
  @IsInt()
  @Type(() => Number)
  profileId: number;

  @ApiProperty({ description: '节点类型' })
  @IsString()
  nodeType: string;

  @ApiProperty({ description: '节点标题' })
  @IsString()
  title: string;

  @ApiProperty({ description: '排序', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  sortOrder?: number;

  @ApiProperty({ description: '节点数据', required: false })
  @IsOptional()
  nodeData?: Record<string, any>;
}

export class UpdateNodeDto {
  @ApiProperty({ description: '节点标题' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiProperty({ description: '排序', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  sortOrder?: number;

  @ApiProperty({ description: '节点数据', required: false })
  @IsOptional()
  nodeData?: Record<string, any>;
}