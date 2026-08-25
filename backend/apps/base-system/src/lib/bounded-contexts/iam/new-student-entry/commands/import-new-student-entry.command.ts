export interface ImportRow {
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  status: string;
  center: string;
  selectionTag?: string | null;
  position?: string | null; // 新增
}

export class ImportNewStudentEntryCommand {
  constructor(public readonly rows: ImportRow[]) {}
}
