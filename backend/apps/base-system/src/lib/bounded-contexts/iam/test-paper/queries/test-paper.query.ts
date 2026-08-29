export class PageTestPapersQuery {
  constructor(
    public readonly current: number,
    public readonly size: number,
    public readonly name?: string,
    public readonly status?: string,
  ) {}
}

export class GetTestPaperDetailQuery {
  constructor(public readonly id: number) {}
}
