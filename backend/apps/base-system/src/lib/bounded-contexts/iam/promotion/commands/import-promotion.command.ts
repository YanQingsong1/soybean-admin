export interface ImportPromotionRow {
  employeeId: string;
  name: string;
  gender: string;
  transferDate: string;
  transferType: string;
  preCenter: string;
  preLevel: string;
  prePosition: string;
  postCenter: string;
  postLevel: string;
  postPosition: string;
  status: string;
}

export class ImportPromotionCommand {
  constructor(public readonly rows: ImportPromotionRow[]) {}
}
