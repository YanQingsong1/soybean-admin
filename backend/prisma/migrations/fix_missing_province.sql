-- =====================================================================
-- 补充迁移：为缺失 province 列的表添加 province 字段
-- 同时修复 dashboard_target 和 progress_board 的唯一约束
-- =====================================================================

BEGIN;

-- 1. 为 promotion 表添加 province 列
ALTER TABLE promotion ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';

-- 2. 为 active_student 表添加 province 列
ALTER TABLE active_student ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';

-- 3. 为 resigned_student 表添加 province 列
ALTER TABLE resigned_student ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';

-- 4. 为 talent_elimination_pool 表添加 province 列
ALTER TABLE talent_elimination_pool ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';

-- 5. 修复 dashboard_target 唯一约束（先删除旧约束，再创建新的）
DO $$
BEGIN
    -- 删除旧的唯一约束（不含 province 的那个）
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'dashboard_target_view_type_period_key_center_key'
    ) THEN
        ALTER TABLE dashboard_target DROP CONSTRAINT dashboard_target_view_type_period_key_center_key;
    END IF;
    -- 删除旧的索引（如果存在）
    IF EXISTS (
        SELECT 1 FROM pg_indexes WHERE indexname = 'dashboard_target_view_type_period_key_center_key'
    ) THEN
        DROP INDEX dashboard_target_view_type_period_key_center_key;
    END IF;
    -- 创建新的唯一约束（含 province）
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'dashboard_target_unique'
    ) THEN
        ALTER TABLE dashboard_target
          ADD CONSTRAINT dashboard_target_unique UNIQUE (view_type, period_key, center, province);
    END IF;
END $$;

-- 6. 修复 progress_board 唯一约束
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'progress_board_unique'
    ) THEN
        ALTER TABLE progress_board
          ADD CONSTRAINT progress_board_unique UNIQUE (module, period, center, province);
    END IF;
END $$;

-- 7. 修复 indicator_setting 唯一约束
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'indicator_setting_unique'
    ) THEN
        ALTER TABLE indicator_setting
          ADD CONSTRAINT indicator_setting_unique UNIQUE (key, period, center, province);
    END IF;
END $$;

COMMIT;
