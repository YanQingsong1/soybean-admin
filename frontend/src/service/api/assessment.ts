import { request } from '../request';

// ============ 题库 ============
export function fetchQuestionList(params?: Api.Assessment.QuestionSearchParams) {
  return request<Api.Assessment.QuestionList>({
    url: '/question',
    method: 'get',
    params,
  });
}

export function createQuestion(data: Api.Assessment.QuestionCreateParams) {
  return request({ url: '/question', method: 'post', data });
}

export function updateQuestion(id: number, data: Api.Assessment.QuestionCreateParams) {
  return request({ url: `/question/${id}`, method: 'put', data });
}

export function deleteQuestion(id: number) {
  return request({ url: `/question/${id}`, method: 'delete' });
}

// ============ 试卷(组卷) ============
export function fetchTestPaperList(params?: Api.Assessment.PaperSearchParams) {
  return request<Api.Assessment.PaperList>({
    url: '/test-paper',
    method: 'get',
    params,
  });
}

export function getTestPaperDetail(id: number) {
  return request<Api.Assessment.PaperDetail>({
    url: `/test-paper/${id}`,
    method: 'get',
  });
}

export function createTestPaper(data: Api.Assessment.PaperCreateParams) {
  return request({ url: '/test-paper', method: 'post', data });
}

export function updateTestPaper(id: number, data: Api.Assessment.PaperUpdateParams) {
  return request({ url: `/test-paper/${id}`, method: 'put', data });
}

export function deleteTestPaper(id: number) {
  return request({ url: `/test-paper/${id}`, method: 'delete' });
}

// ============ 考试 ============
/** 下发考试(生成考试链接) */
export function createExamRecord(data: Api.Assessment.ExamRecordCreateParams) {
  return request<Api.Assessment.ExamRecordCreated>({
    url: '/exam/record',
    method: 'post',
    data,
  });
}

/** 学员凭 token 开始考试(免登录) */
export function startExamByToken(token: string) {
  return request<Api.Assessment.ExamStartResult>({
    url: `/exam/start/${token}`,
    method: 'get',
  });
}

/** 学员交卷(免登录, 自动判分) */
export function submitExam(data: Api.Assessment.SubmitExamParams) {
  return request<Api.Assessment.ExamSubmitResult>({
    url: '/exam/submit',
    method: 'post',
    data,
  });
}

/** 考试成绩与答题明细 */
export function getExamResult(examRecordId: number) {
  return request<Api.Assessment.ExamResult>({
    url: `/exam/result/${examRecordId}`,
    method: 'get',
  });
}

/** 分页查询考试记录 */
export function fetchExamRecords(params?: Api.Assessment.ExamRecordSearchParams) {
  return request<Api.Assessment.ExamRecordList>({
    url: '/exam/records',
    method: 'get',
    params,
  });
}

// ============ 考试下发(开放链接, 多人可用) ============
/** 管理端下发考试: 生成可复用的下发链接 */
export function distributeExam(params: Api.Assessment.DistributeExamParams) {
  return request<Api.Assessment.DistributeExamResult>({
    url: '/exam-distribute',
    method: 'post',
    data: params,
  });
}

/** 学员凭下发 token + 姓名 + 工号 验证身份(免登录), 返回一次性考试 token */
export function verifyDistribute(params: Api.Assessment.VerifyDistributeParams) {
  return request<Api.Assessment.VerifyDistributeResult>({
    url: '/exam-distribute/verify',
    method: 'get',
    params,
  });
}
