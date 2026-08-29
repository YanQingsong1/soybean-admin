import { ApiProperty } from '@nestjs/swagger';

export interface EmployeeProperties {
  id: number;
  employeeId: string;
  name: string;
  age: number | null; // 新增：年龄
  gender: string;
  entryDate: Date;
  center: string;
  selectionTag: string | null;
  jobLevel: string;
  position: string;
  educationTag: string | null;
  major: string | null; // 新增：最高学历专业
  firstLine: string | null;
  elimination: string | null;
}

export class EmployeeReadModel {
  @ApiProperty() id: number;
  @ApiProperty() employeeId: string;
  @ApiProperty() name: string;
  @ApiProperty() age: number | null;
  @ApiProperty() gender: string;
  @ApiProperty() entryDate: Date;
  @ApiProperty() center: string;
  @ApiProperty() selectionTag: string | null;
  @ApiProperty() jobLevel: string;
  @ApiProperty() position: string;
  @ApiProperty() educationTag: string | null;
  @ApiProperty() major: string | null;
  @ApiProperty() firstLine: string | null;
  @ApiProperty() elimination: string | null;
}
