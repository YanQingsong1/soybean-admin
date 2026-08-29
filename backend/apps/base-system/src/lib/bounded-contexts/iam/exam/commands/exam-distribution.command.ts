/** 下发考试(开放链接, 多人可用): 生成可复用的下发 token */
export class CreateExamDistributionCommand {
  constructor(
    public readonly testPaperId: number,
    public readonly nodeType: string, // rotation_exam / fixation_exam
  ) {}
}

/**
 * 学员凭下发 token + 姓名 + 工号 验证身份:
 * 校验 development_profile, 命中后为该学员创建各自的 ExamRecord(一次性考试 token)
 * 返回考试 token 供后续 start/submit 使用
 */
export class VerifyDistributeCommand {
  constructor(
    public readonly distributeToken: string,
    public readonly name: string,
    public readonly employeeId: string,
  ) {}
}
