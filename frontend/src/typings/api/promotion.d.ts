declare namespace Api {
  namespace Promotion {
    interface Entry {
      id: number;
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

    interface List {
      records: Entry[];
      total: number;
      current: number;
      size: number;
    }

    interface SearchParams {
      current: number;
      size: number;
      transferDateStart?: string;
      transferDateEnd?: string;
      preLevel?: string;
      prePosition?: string;
      postLevel?: string;
      postPosition?: string;
    }
  }
}
