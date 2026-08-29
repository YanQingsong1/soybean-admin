export interface SubmitAnswerItem {
  questionId: number;
  answer: any;
}

/** 创建考试记录(下发考试), 生成一次性 token */
export class CreateExamRecordCommand {
  constructor(
    public readonly testPaperId: number,
    public readonly studentUserId: string,
    public readonly studentName: string,
    public readonly profileNodeId: number | null,
  ) {}
}

/** 学员凭 token 开始考试, 返回试卷题目(不含标准答案) */
export class StartExamByTokenQuery {
  constructor(public readonly token: string) {}
}

/** 交卷: 自动判分并回填 development_profile_node.nodeData */
export class SubmitExamCommand {
  constructor(
    public readonly token: string,
    public readonly answers: SubmitAnswerItem[],
  ) {}
}

/** 查询考试成绩与答题明细 */
export class GetExamResultQuery {
  constructor(public readonly examRecordId: number) {}
}

/** 按试卷/学员/档案节点查询考试记录列表 */
export class PageExamRecordsQuery {
  constructor(
    public readonly current: number,
    public readonly size: number,
    public readonly testPaperId?: number,
    public readonly studentUserId?: string,
    public readonly profileNodeId?: number,
  ) {}
}
