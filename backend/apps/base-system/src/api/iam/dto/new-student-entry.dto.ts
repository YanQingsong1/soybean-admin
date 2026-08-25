import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
} from 'class-validator';

export class CreateNewStudentEntryDto {
  @ApiProperty({ description: '工号' })
  @IsString()
  @IsNotEmpty()
  employeeId: string;

  @ApiProperty({ description: '姓名' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: '性别' })
  @IsString()
  @IsNotEmpty()
  gender: string;

  @ApiProperty({ description: '入职日期' })
  @IsDateString()
  @IsNotEmpty()
  entryDate: string;

  @ApiProperty({ description: '在职状态', default: 'active' })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({ description: '所在中心' })
  @IsString()
  @IsNotEmpty()
  center: string;

  @ApiProperty({ description: '选拔标签', required: false })
  @IsString()
  @IsOptional()
  selectionTag?: string;

  @ApiProperty({ description: '岗位名称', required: false })
  @IsString()
  @IsOptional()
  position?: string;
}

export class UpdateNewStudentEntryDto {
  @ApiProperty({ description: '姓名', required: false })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({ description: '性别', required: false })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiProperty({ description: '入职日期', required: false })
  @IsDateString()
  @IsOptional()
  entryDate?: string;

  @ApiProperty({ description: '在职状态', required: false })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({ description: '所在中心', required: false })
  @IsString()
  @IsOptional()
  center?: string;

  @ApiProperty({ description: '选拔标签', required: false })
  @IsString()
  @IsOptional()
  selectionTag?: string;

  @ApiProperty({ description: '岗位名称', required: false })
  @IsString()
  @IsOptional()
  position?: string;
}

