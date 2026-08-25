import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, IsInt, IsDateString } from 'class-validator';

export class PageEmployeesDto {
  @ApiProperty({ default: 1 })
  @IsInt()
  @Type(() => Number)
  current: number;

  @ApiProperty({ default: 10 })
  @IsInt()
  @Type(() => Number)
  size: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  center?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  position?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  jobLevel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  entryDateStart?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  entryDateEnd?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  educationExclude?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  educationInclude?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  selectionTag?: string;

  // 新增：拼音搜索
  @ApiProperty({ required: false, description: '拼音（全拼或首字母）' })
  @IsOptional()
  @IsString()
  pinyin?: string;
}
