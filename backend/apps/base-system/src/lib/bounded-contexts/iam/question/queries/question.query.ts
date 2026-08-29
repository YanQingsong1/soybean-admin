export class PageQuestionsQuery {
  constructor(
    public readonly current: number,
    public readonly size: number,
    public readonly type?: string,
    public readonly category?: string,
    public readonly difficulty?: string,
    public readonly keyword?: string,
  ) {}
}
