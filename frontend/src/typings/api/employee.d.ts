declare namespace Api {
  namespace Employee {
    interface Entry {
      id: number;
      employeeId: string;
      name: string;
      age: number | null;
      gender: string;
      entryDate: string;
      center: string;
      selectionTag: string | null;
      jobLevel: string;
      position: string;
      educationTag: string | null;
      major: string | null;
      firstLine: string | null;
      elimination: string | null;
    }

    interface List {
      records: Entry[];
      total: number;
      current: number;
      size: number;
    }

    interface SearchParams {
      current: number;
      size: number;
      name?: string;
      center?: string;
      position?: string;
      jobLevel?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
      educationExclude?: string; // 排除的学历标签，逗号分隔
      educationInclude?: string; // 包含的学历标签，逗号分隔
      selectionTag?: string;     // 选拔标签
    }

    interface CreateParams {
      employeeId: string;
      name: string;
      age?: number;
      gender: string;
      entryDate: string;
      center: string;
      selectionTag?: string;
      jobLevel: string;
      position: string;
      educationTag?: string;
      major?: string;
      firstLine?: string;
      elimination?: string;
    }

    type UpdateParams = Partial<CreateParams>;
  }
}
