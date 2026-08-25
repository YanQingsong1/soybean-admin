import { ApiProperty } from '@nestjs/swagger';

export interface EmployeeProperties {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  entryDate: Date;
  center: string;
  selectionTag: string | null;
  jobLevel: string;
  position: string;
  educationTag: string | null; // 新增
  firstLine: string | null; // 新增
  elimination: string | null; // 新增
}

export class EmployeeReadModel {
  @ApiProperty() id: number;
  @ApiProperty() employeeId: string;
  @ApiProperty() name: string;
  @ApiProperty() gender: string;
  @ApiProperty() entryDate: Date;
  @ApiProperty() center: string;
  @ApiProperty() selectionTag: string | null;
  @ApiProperty() jobLevel: string;
  @ApiProperty() position: string;
  @ApiProperty() educationTag: string | null;
  @ApiProperty() firstLine: string | null;
  @ApiProperty() elimination: string | null;
}
