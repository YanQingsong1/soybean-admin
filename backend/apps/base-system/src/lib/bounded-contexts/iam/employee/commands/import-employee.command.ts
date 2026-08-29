export interface ImportEmployeeRow {
  employeeId: string;
  name: string;
  age: number | null; // 新增：年龄
  gender: string;
  entryDate: string;
  center: string;
  selectionTag: string | null;
  jobLevel: string;
  position: string;
  educationTag: string | null;
  major: string | null; // 新增：最高学历专业
  firstLine: string | null;
  elimination: string | null;
}

export class ImportEmployeeCommand {
  constructor(public readonly rows: ImportEmployeeRow[]) {}
}
