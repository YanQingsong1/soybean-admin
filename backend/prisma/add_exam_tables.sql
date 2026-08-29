-- 考试系统建表脚本（仅客观题，交卷自动判分）
-- 对应 schema.prisma 中的 Question/TestPaper/TestPaperQuestion/ExamRecord/ExamAnswer

-- 题库
CREATE TABLE IF NOT EXISTS "question" (
    "id" SERIAL PRIMARY KEY,
    "type" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "options" JSONB,
    "answer" JSONB NOT NULL,
    "difficulty" VARCHAR(20),
    "category" VARCHAR(100),
    "score" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "analysis" TEXT,
    "creator_id" VARCHAR(50),
    "province" VARCHAR(50) NOT NULL DEFAULT 'henan',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT now()
);
COMMENT ON TABLE "question" IS '题库（仅客观题）';

-- 试卷
CREATE TABLE IF NOT EXISTS "test_paper" (
    "id" SERIAL PRIMARY KEY,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "total_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "duration" INTEGER NOT NULL DEFAULT 60,
    "pass_score" DOUBLE PRECISION NOT NULL DEFAULT 60,
    "status" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "creator_id" VARCHAR(50),
    "province" VARCHAR(50) NOT NULL DEFAULT 'henan',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT now()
);
COMMENT ON TABLE "test_paper" IS '试卷';

-- 试卷-题目关联
CREATE TABLE IF NOT EXISTS "test_paper_question" (
    "id" SERIAL PRIMARY KEY,
    "test_paper_id" INTEGER NOT NULL,
    "question_id" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 1,
    CONSTRAINT "test_paper_question_test_paper_id_fkey" FOREIGN KEY ("test_paper_id") REFERENCES "test_paper"("id") ON DELETE CASCADE,
    CONSTRAINT "test_paper_question_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "question"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "test_paper_question_test_paper_id_idx" ON "test_paper_question"("test_paper_id");
CREATE INDEX IF NOT EXISTS "test_paper_question_question_id_idx" ON "test_paper_question"("question_id");

-- 考试记录（与 development_profile_node 绑定）
CREATE TABLE IF NOT EXISTS "exam_record" (
    "id" SERIAL PRIMARY KEY,
    "test_paper_id" INTEGER NOT NULL,
    "student_user_id" VARCHAR(50) NOT NULL,
    "student_name" VARCHAR(50) NOT NULL,
    "profile_node_id" INTEGER,                       -- 绑定 development_profile_node.id
    "token" VARCHAR(64) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'in_progress',
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    "submitted_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    CONSTRAINT "exam_record_test_paper_id_fkey" FOREIGN KEY ("test_paper_id") REFERENCES "test_paper"("id")
);
CREATE INDEX IF NOT EXISTS "exam_record_test_paper_id_idx" ON "exam_record"("test_paper_id");
CREATE INDEX IF NOT EXISTS "exam_record_student_user_id_idx" ON "exam_record"("student_user_id");
CREATE INDEX IF NOT EXISTS "exam_record_profile_node_id_idx" ON "exam_record"("profile_node_id");
CREATE INDEX IF NOT EXISTS "exam_record_token_idx" ON "exam_record"("token");

-- 答题明细
CREATE TABLE IF NOT EXISTS "exam_answer" (
    "id" SERIAL PRIMARY KEY,
    "exam_record_id" INTEGER NOT NULL,
    "question_id" INTEGER NOT NULL,
    "answer" JSONB,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    CONSTRAINT "exam_answer_exam_record_id_fkey" FOREIGN KEY ("exam_record_id") REFERENCES "exam_record"("id") ON DELETE CASCADE,
    CONSTRAINT "exam_answer_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "question"("id")
);
CREATE INDEX IF NOT EXISTS "exam_answer_exam_record_id_idx" ON "exam_answer"("exam_record_id");
