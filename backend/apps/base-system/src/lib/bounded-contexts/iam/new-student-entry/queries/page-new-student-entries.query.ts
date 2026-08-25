export class PageNewStudentEntriesQuery {
  constructor(
    public readonly params: {
      current: number;
      size: number;
      employeeId?: string;
      name?: string;
      center?: string;
      selectionTag?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    },
  ) {}
}
