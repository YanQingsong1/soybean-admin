import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, IsString, IsInt, IsDateString } from 'class-validator';

export class PagePromotionsDto {
  @ApiProperty({ description: '当前页码', default: 1 })
  @IsInt()
  @Type(() => Number)
  current: number;

  @ApiProperty({ description: '每页大小', default: 10 })
  @IsInt()
  @Type(() => Number)
  size: number;

  @ApiProperty({ description: '异动日期开始', required: false })
  @IsOptional()
  @IsDateString()
  transferDateStart?: string;

  @ApiProperty({ description: '异动日期结束', required: false })
  @IsOptional()
  @IsDateString()
  transferDateEnd?: string;

  @ApiProperty({ description: '异动前职级', required: false })
  @IsOptional()
  @IsString()
  preLevel?: string;

  @ApiProperty({ description: '异动前岗位', required: false })
  @IsOptional()
  @IsString()
  prePosition?: string;

  @ApiProperty({ description: '异动后职级', required: false })
  @IsOptional()
  @IsString()
  postLevel?: string;

  @ApiProperty({ description: '异动后岗位', required: false })
  @IsOptional()
  @IsString()
  postPosition?: string;
}
