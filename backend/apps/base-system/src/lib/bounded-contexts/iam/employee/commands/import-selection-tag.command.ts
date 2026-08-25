export interface ImportSelectionTagRow {
  employeeId: string;
  capabilityLevel: string;
  certificationResult: string;
  certificationDate: string; // 任职资格获得时间
}

export class ImportSelectionTagCommand {
  constructor(
    public readonly rows: ImportSelectionTagRow[],
    public readonly startDate?: string, // 仅导入此日期之后（含当天）的数据
  ) {}
}
