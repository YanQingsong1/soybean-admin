declare namespace Api {
  namespace Assessment {
    // 题型: mcq 单选 / multi 多选 / truefalse 判断 / fill 填空 / matching 匹配
    type QuestionType = 'mcq' | 'multi' | 'truefalse' | 'fill' | 'matching';

    interface Question {
      id: number;
      type: QuestionType;
      content: string;
      options: any;
      answer: any;
      difficulty: string | null;
      category: string | null;
      score: number;
      analysis: string | null;
      creatorId: string | null;
      province: string;
      createdAt: string;
      updatedAt: string;
    }

    interface QuestionList {
      records: Question[];
      total: number;
      current: number;
      size: number;
    }

    interface QuestionSearchParams {
      current: number;
      size: number;
      type?: string;
      category?: string;
      difficulty?: string;
      keyword?: string;
    }

    interface QuestionCreateParams {
      type: QuestionType;
      content: string;
      options?: any;
      answer?: any;
      difficulty?: string;
      category?: string;
      score?: number;
      analysis?: string;
    }

    // 试卷
    interface PaperQuestionItem {
      questionId: number;
      score: number;
    }

    interface TestPaper {
      id: number;
      name: string;
      description: string | null;
      totalScore: number;
      duration: number;
      passScore: number;
      status: string;
      creatorId: string | null;
      province: string;
      createdAt: string;
      updatedAt: string;
      _count?: { questions: number };
    }

    interface PaperList {
      records: TestPaper[];
      total: number;
      current: number;
      size: number;
    }

    interface PaperSearchParams {
      current: number;
      size: number;
      name?: string;
      status?: string;
    }

    interface PaperDetailQuestion {
      id: number;
      testPaperId: number;
      questionId: number;
      sortOrder: number;
      score: number;
      question: Question;
    }

    interface PaperDetail extends TestPaper {
      questions: PaperDetailQuestion[];
    }

    interface PaperCreateParams {
      name: string;
      description?: string;
      duration: number;
      passScore: number;
      questions: PaperQuestionItem[];
    }

    interface PaperUpdateParams extends PaperCreateParams {
      status: string;
    }

    // 考试记录
    interface ExamRecord {
      id: number;
      testPaperId: number;
      studentUserId: string;
      studentName: string;
      profileNodeId: number | null;
      token: string;
      status: string;
      score: number;
      startedAt: string;
      submittedAt: string | null;
      createdAt: string;
      updatedAt: string;
      testPaper?: { name: string; totalScore: number; passScore: number };
    }

    interface ExamRecordList {
      records: ExamRecord[];
      total: number;
      current: number;
      size: number;
    }

    interface ExamRecordSearchParams {
      current: number;
      size: number;
      testPaperId?: number;
      studentUserId?: string;
      profileNodeId?: number;
    }

    interface ExamRecordCreateParams {
      testPaperId: number;
      studentUserId: string;
      studentName: string;
      profileNodeId?: number;
    }

    interface ExamRecordCreated {
      id: number;
      testPaperId: number;
      studentUserId: string;
      studentName: string;
      profileNodeId: number | null;
      token: string;
      status: string;
      score: number;
      startedAt: string;
      submittedAt: string | null;
      createdAt: string;
      updatedAt: string;
      testPaper?: { name: string; duration: number };
    }

    // 学员答题
    interface ExamQuestion {
      questionId: number;
      sortOrder: number;
      score: number;
      type: QuestionType;
      content: string;
      options: any;
    }

    interface ExamStartResult {
      ok: boolean;
      message?: string;
      examRecordId?: number;
      paperName?: string;
      duration?: number;
      totalScore?: number;
      studentName?: string;
      startedAt?: string;
      questions?: ExamQuestion[];
    }

    interface SubmitAnswerItem {
      questionId: number;
      answer: any;
    }

    interface SubmitExamParams {
      token: string;
      answers: SubmitAnswerItem[];
    }

    interface ExamSubmitResult {
      ok: boolean;
      message?: string;
      examRecordId?: number;
      score?: number;
      totalScore?: number;
      passScore?: number;
      passed?: boolean;
    }

    // 考试结果明细
    interface ExamResultAnswer {
      questionId: number;
      type: QuestionType;
      content: string;
      options: any;
      standardAnswer: any;
      userAnswer: any;
      isCorrect: boolean;
      score: number;
      fullScore: number;
      analysis: string | null;
    }

    interface ExamResult {
      examRecordId: number;
      paperName: string;
      studentName: string;
      studentUserId: string;
      score: number;
      totalScore: number;
      passScore: number;
      passed: boolean;
      status: string;
      startedAt: string;
      submittedAt: string | null;
      profileNodeId: number | null;
      answers: ExamResultAnswer[];
    }

    // 考试下发(开放链接, 多人可用)
    type DistributeNodeType = 'rotation_exam' | 'fixation_exam';

    interface DistributeExamParams {
      testPaperId: number;
      nodeType: DistributeNodeType;
    }

    interface DistributeExamResult {
      ok: boolean;
      message?: string;
      id?: number;
      token?: string;
      testPaperId?: number;
      nodeType?: DistributeNodeType;
      paperName?: string;
    }

    interface VerifyDistributeParams {
      token: string;
      name: string;
      employeeId: string;
    }

    interface VerifyDistributeResult {
      ok: boolean;
      message?: string;
      examToken?: string;
      paperName?: string;
      studentName?: string;
    }
  }
}
