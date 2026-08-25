import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, IsInt, IsDateString } from 'class-validator';

export class PageResignedStudentsDto {
  @ApiProperty({ description: '当前页码', default: 1 })
  @IsInt()
  @Type(() => Number)
  current: number;

  @ApiProperty({ description: '每页大小', default: 10 })
  @IsInt()
  @Type(() => Number)
  size: number;

  @ApiProperty({ description: '姓名', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ description: '所在中心', required: false })
  @IsOptional()
  @IsString()
  center?: string;

  @ApiProperty({ description: '选拔标签', required: false })
  @IsOptional()
  @IsString()
  selectionTag?: string;

  @ApiProperty({ description: '入职日期开始', required: false })
  @IsOptional()
  @IsDateString()
  entryDateStart?: string;

  @ApiProperty({ description: '入职日期结束', required: false })
  @IsOptional()
  @IsDateString()
  entryDateEnd?: string;

  @ApiProperty({ description: '离职日期开始', required: false })
  @IsOptional()
  @IsDateString()
  leaveDateStart?: string;

  @ApiProperty({ description: '离职日期结束', required: false })
  @IsOptional()
  @IsDateString()
  leaveDateEnd?: string;
}
