export class UpdateEmployeeCommand {
  constructor(
    public readonly id: number,
    public readonly data: {
      name?: string;
      gender?: string;
      entryDate?: string;
      center?: string;
      selectionTag?: string;
      jobLevel?: string;
      position?: string;
      educationTag?: string; // 新增
      firstLine?: string; // 新增
      elimination?: string; // 新增
    },
  ) {}
}
