import { ApiProperty } from '@nestjs/swagger';

export interface DevelopmentProfileProperties {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: Date;
  center: string;
  selectionTag: string | null;
  position: string | null;
  latestRecordDate: Date | null;
  trainingDirection: string | null;
}

export class DevelopmentProfileReadModel {
  @ApiProperty({ description: 'ID' }) id: number;
  @ApiProperty({ description: '工号' }) employeeId: string;
  @ApiProperty({ description: '姓名' }) name: string;
  @ApiProperty({ description: '性别' }) gender: string;
  @ApiProperty({ description: '入职日期' }) entryDate: Date;
  @ApiProperty({ description: '所在中心' }) center: string;
  @ApiProperty({ description: '选拔标签' }) selectionTag: string | null;
  @ApiProperty({ description: '岗位名称' }) position: string | null;
  @ApiProperty({ description: '最新在职记录' }) latestRecordDate: Date | null;
  @ApiProperty({ description: '培养方向' }) trainingDirection: string | null;
}
