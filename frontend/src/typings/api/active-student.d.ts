declare namespace Api {
  namespace ActiveStudent {
    interface Entry {
      id: number;
      employeeId: string;
      name: string;
      gender: string;
      entryDate: string;
      center: string;
      selectionTag: string | null;
      position?: string | null;     // 新增
      latestRecordDate: string | null;   // 新增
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
      selectionTag?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    }
  }
}
