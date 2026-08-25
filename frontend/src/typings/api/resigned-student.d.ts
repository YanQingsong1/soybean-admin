declare namespace Api {
  namespace ResignedStudent {
    interface Entry {
      id: number;
      employeeId: string;
      name: string;
      gender: string;
      entryDate: string;
      center: string;
      leaveDate: string;
      leaveReason: string | null;
      position?: string | null;
      selectionTag: string | null;
      createdAt: string;
      updatedAt: string;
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
      leaveDateStart?: string;
      leaveDateEnd?: string;
    }
  }
}
