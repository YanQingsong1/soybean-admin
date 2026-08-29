-- 考试下发批次(开放链接, 多人可用) + exam_record 扩展字段
-- 对应 schema.prisma 中的 ExamDistribution 模型及 ExamRecord 新增字段

-- 1. 考试下发批次表
CREATE TABLE IF NOT EXISTS "exam_distribution" (
    "id" SERIAL PRIMARY KEY,
    "token" VARCHAR(64) NOT NULL,
    "test_paper_id" INTEGER NOT NULL,
    "node_type" VARCHAR(50) NOT NULL,                 -- rotation_exam / fixation_exam
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT now(),
    CONSTRAINT "exam_distribution_test_paper_id_fkey" FOREIGN KEY ("test_paper_id") REFERENCES "test_paper"("id")
);
CREATE INDEX IF NOT EXISTS "exam_distribution_token_idx" ON "exam_distribution"("token");
CREATE INDEX IF NOT EXISTS "exam_distribution_test_paper_id_idx" ON "exam_distribution"("test_paper_id");
COMMENT ON TABLE "exam_distribution" IS '考试下发批次（开放链接，多人可用）';

-- 2. exam_record 新增字段：下发批次带入的节点类型 + 验证身份后绑定的档案 id
ALTER TABLE "exam_record" ADD COLUMN IF NOT EXISTS "node_type" VARCHAR(50);
ALTER TABLE "exam_record" ADD COLUMN IF NOT EXISTS "profile_id" INTEGER;
CREATE INDEX IF NOT EXISTS "exam_record_profile_id_idx" ON "exam_record"("profile_id");
COMMENT ON COLUMN "exam_record"."node_type" IS '下发批次带入的节点类型(rotation_exam/fixation_exam)';
COMMENT ON COLUMN "exam_record"."profile_id" IS '验证身份后绑定的 development_profile.id';
