export class PagePromotionsQuery {
  constructor(
    public readonly params: {
      current: number;
      size: number;
      transferDateStart?: string;
      transferDateEnd?: string;
      preLevel?: string;
      prePosition?: string;
      postLevel?: string;
      postPosition?: string;
    },
  ) {}
}
