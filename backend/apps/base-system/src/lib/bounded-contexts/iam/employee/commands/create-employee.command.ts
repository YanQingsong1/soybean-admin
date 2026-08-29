export class CreateEmployeeCommand {
  constructor(
    public readonly data: {
      employeeId: string;
      name: string;
      age?: number; // 新增：年龄
      gender: string;
      entryDate: string;
      center: string;
      selectionTag?: string;
      jobLevel: string;
      position: string;
      educationTag?: string;
      major?: string; // 新增：最高学历专业
      firstLine?: string;
      elimination?: string;
    },
  ) {}
}
