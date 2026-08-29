import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsString } from 'class-validator';

/** 下发考试(生成可复用链接) */
export class CreateExamDistributionDto {
  @ApiProperty({ description: '试卷 id' })
  @IsInt()
  @Type(() => Number)
  testPaperId: number;

  @ApiProperty({
    description: '节点类型',
    enum: ['rotation_exam', 'fixation_exam'],
  })
  @IsString()
  @IsIn(['rotation_exam', 'fixation_exam'])
  nodeType: 'rotation_exam' | 'fixation_exam';
}

/** 学员验证身份(凭下发 token + 姓名 + 工号) */
export class VerifyDistributeDto {
  @ApiProperty({ description: '下发 token' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({ description: '姓名' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: '工号' })
  @IsString()
  @IsNotEmpty()
  employeeId: string;
}
