export interface ImportEmployeeRow {
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  selectionTag: string | null;
  jobLevel: string;
  position: string;
  educationTag: string | null; // 新增
  firstLine: string | null; // 新增
  elimination: string | null; // 新增
}

export class ImportEmployeeCommand {
  constructor(public readonly rows: ImportEmployeeRow[]) {}
}
