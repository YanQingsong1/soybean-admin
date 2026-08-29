import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class PaperQuestionItemDto {
  @ApiProperty({ description: '题目 id' })
  @IsInt()
  questionId: number;

  @ApiProperty({ description: '该题在本卷分值' })
  @IsNumber()
  @Min(0)
  score: number;
}

export class CreateTestPaperDto {
  @ApiProperty({ description: '试卷名称' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ description: '说明' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ default: 60, description: '考试时长(分钟)' })
  @IsInt()
  @Min(1)
  duration: number;

  @ApiProperty({ default: 60, description: '及格分' })
  @IsNumber()
  @Min(0)
  passScore: number;

  @ApiPropertyOptional({ type: [PaperQuestionItemDto], description: '题目列表, 草稿时可空' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaperQuestionItemDto)
  questions?: PaperQuestionItemDto[];
}

export class UpdateTestPaperDto extends CreateTestPaperDto {
  @ApiProperty({ default: 'draft', description: '状态 draft/published' })
  @IsString()
  status: string;
}

export class PageTestPapersDto {
  @ApiProperty({ default: 1 })
  @IsInt()
  @Type(() => Number)
  current: number;

  @ApiProperty({ default: 10 })
  @IsInt()
  @Type(() => Number)
  size: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}
