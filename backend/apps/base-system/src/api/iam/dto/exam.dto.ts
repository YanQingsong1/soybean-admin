import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

/** 下发考试(创建考试记录) */
export class CreateExamRecordDto {
  @ApiProperty({ description: '试卷 id' })
  @IsInt()
  @Type(() => Number)
  testPaperId: number;

  @ApiProperty({ description: '学员用户 id' })
  @IsString()
  studentUserId: string;

  @ApiProperty({ description: '学员姓名' })
  @IsString()
  studentName: string;

  @ApiPropertyOptional({ description: '发展档案节点 id(绑定用)' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  profileNodeId?: number;
}

export class SubmitAnswerItemDto {
  @ApiProperty({ description: '题目 id' })
  @IsInt()
  questionId: number;

  @ApiProperty({ description: '学员作答, json' })
  @IsOptional()
  answer: any;
}

/** 交卷 */
export class SubmitExamDto {
  @ApiProperty({ description: '一次性考试 token' })
  @IsString()
  token: string;

  @ApiProperty({ type: [SubmitAnswerItemDto], description: '答题列表' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers: SubmitAnswerItemDto[];
}

export class PageExamRecordsDto {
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
  @IsInt()
  @Type(() => Number)
  testPaperId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  studentUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  profileNodeId?: number;
}
