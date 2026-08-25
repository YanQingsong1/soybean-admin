export interface ImportActiveStudentRow {
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  selectionTag: string | null;
  position: string | null; // 原 employeeType 改为 position
}

export class ImportActiveStudentCommand {
  constructor(
    public readonly rows: ImportActiveStudentRow[],
    public readonly latestRecordDate: Date, // 来自文件名
  ) {}
}
