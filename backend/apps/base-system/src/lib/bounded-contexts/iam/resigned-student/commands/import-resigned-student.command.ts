export interface ImportResignedRow {
  employeeId: string;
  name: string;
  gender: string;
  entryDate: string;
  center: string;
  leaveDate: string;
  leaveReason: string | null;
  selectionTag: string | null;
  position?: string | null; // 新增，可选
}

export class ImportResignedStudentCommand {
  constructor(public readonly rows: ImportResignedRow[]) {}
}
