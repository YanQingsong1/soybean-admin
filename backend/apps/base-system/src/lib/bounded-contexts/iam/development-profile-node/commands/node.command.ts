export class CreateNodeCommand {
  constructor(
    public readonly profileId: number,
    public readonly nodeType: string,
    public readonly title: string,
    public readonly sortOrder: number,
    public readonly nodeData: Record<string, any>,
  ) {}
}

export class UpdateNodeCommand {
  constructor(
    public readonly id: number,
    public readonly title: string,
    public readonly sortOrder: number,
    public readonly nodeData: Record<string, any>,
  ) {}
}

export class DeleteNodeCommand {
  constructor(
    public readonly id: number,
  ) {}
}