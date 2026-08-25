export class PageActiveStudentsQuery {
  constructor(
    public readonly params: {
      current: number;
      size: number;
      name?: string;
      center?: string;
      selectionTag?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    },
  ) {}
}
