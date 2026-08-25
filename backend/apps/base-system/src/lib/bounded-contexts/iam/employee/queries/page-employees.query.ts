export class PageEmployeesQuery {
  constructor(
    public readonly params: {
      current: number;
      size: number;
      name?: string;
      center?: string;
      position?: string;
      jobLevel?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
      educationExclude?: string;
      educationInclude?: string;
      selectionTag?: string;
      pinyin?: string; // 新增：拼音搜索关键字
    },
  ) {}
}
