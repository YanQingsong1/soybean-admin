import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export enum QuestionType {
  MCQ = 'mcq',
  MULTI = 'multi',
  TRUEFALSE = 'truefalse',
  FILL = 'fill',
  MATCHING = 'matching',
}

export class CreateQuestionDto {
  @ApiProperty({ enum: QuestionType, description: '题型' })
  @IsEnum(QuestionType)
  type: string;

  @ApiProperty({ description: '题干' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: '选项/匹配项, json' })
  @IsOptional()
  options?: any;

  @ApiProperty({ description: '标准答案, json' })
  @IsDefined({ message: '答案(answer)必填' })
  answer: any;

  @ApiPropertyOptional({ description: '难度 easy/medium/hard' })
  @IsOptional()
  @IsString()
  difficulty?: string;

  @ApiPropertyOptional({ description: '分类' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ default: 1, description: '默认分值' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  score?: number;

  @ApiPropertyOptional({ description: '解析' })
  @IsOptional()
  @IsString()
  analysis?: string;
}

export class UpdateQuestionDto extends CreateQuestionDto {}

export class PageQuestionsDto {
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
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  difficulty?: string;

  @ApiPropertyOptional({ description: '题干关键词' })
  @IsOptional()
  @IsString()
  keyword?: string;
}
