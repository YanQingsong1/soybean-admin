import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsDateString, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateEmployeeDto {
  @ApiProperty({ description: '工号' })
  @IsString()
  employeeId: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty({ description: '年龄', required: false })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  age?: number;

  @ApiProperty()
  @IsString()
  gender: string;

  @ApiProperty()
  @IsDateString()
  entryDate: string;

  @ApiProperty({ description: '所在中心' })
  @IsString()
  center: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  selectionTag?: string;

  @ApiProperty()
  @IsString()
  jobLevel: string;

  @ApiProperty({ description: '岗位名称' })
  @IsString()
  position: string;

  @ApiProperty({ description: '学历标签', required: false })
  @IsOptional()
  @IsString()
  educationTag?: string;

  @ApiProperty({ description: '最高学历专业', required: false })
  @IsOptional()
  @IsString()
  major?: string;

  @ApiProperty({ description: '一级条线', required: false })
  @IsOptional()
  @IsString()
  firstLine?: string;

  @ApiProperty({ description: '育汰', required: false })
  @IsOptional()
  @IsString()
  elimination?: string;
}
