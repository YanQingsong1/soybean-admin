export class PageDevelopmentProfilesQuery {
  constructor(
    public readonly params: {
      current: number;
      size: number;
      name?: string;
      center?: string;
      selectionTag?: string;
      trainingDirection?: string;
      entryDateStart?: string;
      entryDateEnd?: string;
    },
  ) {}
}
