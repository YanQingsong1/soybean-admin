export class CreateQuestionCommand {
  constructor(
    public readonly type: string,
    public readonly content: string,
    public readonly options: any,
    public readonly answer: any,
    public readonly difficulty: string | null,
    public readonly category: string | null,
    public readonly score: number,
    public readonly analysis: string | null,
    public readonly creatorId: string | null,
  ) {}
}

export class UpdateQuestionCommand {
  constructor(
    public readonly id: number,
    public readonly type: string,
    public readonly content: string,
    public readonly options: any,
    public readonly answer: any,
    public readonly difficulty: string | null,
    public readonly category: string | null,
    public readonly score: number,
    public readonly analysis: string | null,
  ) {}
}

export class DeleteQuestionCommand {
  constructor(public readonly id: number) {}
}
