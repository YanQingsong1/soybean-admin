export interface PaperQuestionItem {
  questionId: number;
  score: number;
}

export class CreateTestPaperCommand {
  constructor(
    public readonly name: string,
    public readonly description: string | null,
    public readonly duration: number,
    public readonly passScore: number,
    public readonly questions: PaperQuestionItem[],
    public readonly creatorId: string | null,
  ) {}
}

export class UpdateTestPaperCommand {
  constructor(
    public readonly id: number,
    public readonly name: string,
    public readonly description: string | null,
    public readonly duration: number,
    public readonly passScore: number,
    public readonly status: string,
    public readonly questions: PaperQuestionItem[] | undefined,
  ) {}
}

export class DeleteTestPaperCommand {
  constructor(public readonly id: number) {}
}
