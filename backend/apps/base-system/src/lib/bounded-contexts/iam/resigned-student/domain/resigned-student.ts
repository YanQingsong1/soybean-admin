import { ApiProperty } from '@nestjs/swagger';

export interface ResignedStudentProperties {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: Date;
  center: string;
  leaveDate: Date;
  leaveReason: string | null;
  selectionTag: string | null;
}

export class ResignedStudentReadModel {
  @ApiProperty({ description: 'ID' })
  id: number;

  @ApiProperty({ description: '工号' })
  employeeId: string;

  @ApiProperty({ description: '姓名' })
  name: string;

  @ApiProperty({ description: '性别' })
  gender: string;

  @ApiProperty({ description: '入职日期' })
  entryDate: Date;

  @ApiProperty({ description: '所在中心' })
  center: string;

  @ApiProperty({ description: '离职日期' })
  leaveDate: Date;

  @ApiProperty({ description: '离职原因' })
  leaveReason: string | null;

  @ApiProperty({ description: '选拔标签' })
  selectionTag: string | null;
}
