declare namespace Api {
  namespace NewStudentEntry {
    /** 列表项 */
    interface Entry {
      id: number;
      employeeId: string;
      name: string;
      gender: string;
      entryDate: string;
      status: string;
      center: string;
      selectionTag: string | null;
      position?: string | null;
      createdAt: string;
      updatedAt: string;
    }

    /** 分页列表响应 */
    interface List {
      records: Entry[];
      total: number;
      current: number;
      size: number;
    }

    /** 搜索参数 */
    interface SearchParams {
      current: number;
      size: number;
      employeeId?: string;
      name?: string;
      center?: string;
      selectionTag?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    }

    /** 新增参数 */
    interface CreateParams {
      employeeId: string;
      name: string;
      gender: string;
      entryDate: string;
      status?: string;
      center: string;
      selectionTag?: string;
    }

    /** 更新参数 */
    interface UpdateParams {
      name?: string;
      gender?: string;
      entryDate?: string;
      status?: string;
      center?: string;
      selectionTag?: string;
    }
  }
}
