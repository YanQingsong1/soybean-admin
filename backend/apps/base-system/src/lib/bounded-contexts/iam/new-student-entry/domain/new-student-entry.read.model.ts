import { ApiProperty } from '@nestjs/swagger';

export interface NewStudentEntryProperties {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: Date;
  status: string;
  center: string;
  selectionTag: string | null;
  position?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class NewStudentEntryReadModel {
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

  @ApiProperty({ description: '在职状态' })
  status: string;

  @ApiProperty({ description: '所在中心' })
  center: string;

  @ApiProperty({ description: '选拔标签' })
  selectionTag: string | null;

  @ApiProperty({ description: '岗位名称' })
  position?: string | null;
}
