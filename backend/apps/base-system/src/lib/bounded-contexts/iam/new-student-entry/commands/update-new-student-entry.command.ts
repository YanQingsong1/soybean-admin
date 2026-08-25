export class UpdateNewStudentEntryCommand {
  constructor(
    public readonly id: number,
    public readonly name?: string,
    public readonly gender?: string,
    public readonly entryDate?: string,
    public readonly status?: string,
    public readonly center?: string,
    public readonly selectionTag?: string | null,
    public readonly position?: string | null, // 新增
  ) {}
}
