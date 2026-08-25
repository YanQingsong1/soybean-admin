-- =====================================================================
-- PostgreSQL 全量迁移脚本：添加 province 数据隔离 + 省区/中心配置表
-- 使用方法：在 pgAdmin / DBeaver / Navicat 中，连接 prisma_dev 数据库
--           全选后一次性执行（整段脚本可重复执行，自带幂等保护）
-- 执行完成后，运行：npx prisma generate
-- =====================================================================

BEGIN;

-- =====================================================================
-- 第一部分：修正表和序列 owner 为 prisma_user（解决权限不足问题）
-- =====================================================================
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tableowner <> 'prisma_user'
    LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO prisma_user', r.tablename);
    END LOOP;
END $$;

DO $$
DECLARE
    s RECORD;
BEGIN
    FOR s IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public'
    LOOP
        BEGIN
            EXECUTE format('ALTER SEQUENCE public.%I OWNER TO prisma_user', s.sequence_name);
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END LOOP;
END $$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO prisma_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO prisma_user;

-- =====================================================================
-- 第二部分：给所有业务表 + sys_user 增加 province 列（幂等）
-- =====================================================================
ALTER TABLE sys_user                ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE employee                ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE talent_review           ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE progress_board          ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE talent_training         ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE talent_appointment      ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE talent_elimination      ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE new_student_entry       ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE indicator_setting       ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';
ALTER TABLE dashboard_target        ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan';

-- =====================================================================
-- 第三部分：active_student_count 宽表 -> 规范化结构（保留全部数据）
-- =====================================================================
DO $$
BEGIN
    -- 3.1 如果已存在 center 列，说明已迁移，跳过
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='active_student_count' AND column_name='center'
    ) THEN
        RAISE NOTICE 'active_student_count 已是新结构，跳过迁移';
    ELSE
        -- 3.2 重命名旧表
        ALTER TABLE active_student_count RENAME TO active_student_count_old;

        -- 3.3 新建规范化结构
        CREATE TABLE active_student_count (
            id SERIAL PRIMARY KEY,
            date TIMESTAMP NOT NULL,
            province VARCHAR(50) NOT NULL DEFAULT 'henan',
            center VARCHAR(100) NOT NULL,
            count INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT now()
        );
        ALTER TABLE active_student_count OWNER TO prisma_user;
        ALTER SEQUENCE active_student_count_id_seq OWNER TO prisma_user;

        -- 3.4 迁移数据：每个中心一列 -> 每个中心一行
        INSERT INTO active_student_count (date, province, center, count, created_at)
          SELECT date, 'henan', '郑州', COALESCE("郑州", 0), created_at FROM active_student_count_old;
        INSERT INTO active_student_count (date, province, center, count, created_at)
          SELECT date, 'henan', '漯河', COALESCE("漯河", 0), created_at FROM active_student_count_old;
        INSERT INTO active_student_count (date, province, center, count, created_at)
          SELECT date, 'henan', '商丘', COALESCE("商丘", 0), created_at FROM active_student_count_old;
        INSERT INTO active_student_count (date, province, center, count, created_at)
          SELECT date, 'henan', '新乡', COALESCE("新乡", 0), created_at FROM active_student_count_old;
        INSERT INTO active_student_count (date, province, center, count, created_at)
          SELECT date, 'henan', '全部', COALESCE("全部", 0), created_at FROM active_student_count_old;

        -- 3.5 唯一索引
        CREATE UNIQUE INDEX active_student_count_unique
          ON active_student_count (date, province, center);

        -- 3.6 重置 ID 序列
        PERFORM setval(
          pg_get_serial_sequence('active_student_count', 'id'),
          COALESCE(MAX(id), 1)
        ) FROM active_student_count;

        -- 3.7 删除旧表
        DROP TABLE active_student_count_old;

        RAISE NOTICE 'active_student_count 数据迁移完成';
    END IF;
END $$;

-- =====================================================================
-- 第四部分：selection_date 列修正
-- =====================================================================
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='selection_date' AND column_name='date'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='selection_date' AND column_name='selection_date'
    ) THEN
        ALTER TABLE selection_date RENAME COLUMN date TO selection_date;
        RAISE NOTICE 'selection_date.date -> selection_date renamed';
    END IF;
END $$;

ALTER TABLE selection_date ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT now();

-- =====================================================================
-- 第五部分：创建 sys_province 省区配置表
-- =====================================================================
CREATE TABLE IF NOT EXISTS sys_province (
    id          VARCHAR(100) PRIMARY KEY,
    code        VARCHAR(50)  NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    sort_order  INTEGER      NOT NULL DEFAULT 0,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ENABLED',
    created_at  TIMESTAMP    NOT NULL DEFAULT now(),
    created_by  VARCHAR(50),
    updated_at  TIMESTAMP,
    updated_by  VARCHAR(50)
);
ALTER TABLE sys_province OWNER TO prisma_user;

-- =====================================================================
-- 第六部分：创建 sys_province_center 省区-中心映射表
-- =====================================================================
CREATE TABLE IF NOT EXISTS sys_province_center (
    id          SERIAL       PRIMARY KEY,
    province    VARCHAR(50)  NOT NULL,
    center      VARCHAR(100) NOT NULL,
    center_code VARCHAR(50),
    sort_order  INTEGER      NOT NULL DEFAULT 0,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ENABLED',
    created_at  TIMESTAMP    NOT NULL DEFAULT now(),
    updated_at  TIMESTAMP
);
ALTER TABLE sys_province_center OWNER TO prisma_user;
ALTER SEQUENCE sys_province_center_id_seq OWNER TO prisma_user;

CREATE UNIQUE INDEX IF NOT EXISTS sys_province_center_unique
  ON sys_province_center (province, center);

-- =====================================================================
-- 第七部分：dashboard_target 唯一约束重建（加入 province）
-- =====================================================================
DROP INDEX IF EXISTS dashboard_target_unique;
CREATE UNIQUE INDEX dashboard_target_unique
  ON dashboard_target (view_type, period_key, center, province);

-- =====================================================================
-- 第八部分：种子数据（默认河南省区 + 郑州 / 漯河 / 商丘 / 新乡）
-- =====================================================================
INSERT INTO sys_province (id, code, name, description, sort_order, status, created_at, created_by, updated_at, updated_by)
VALUES (
  'henan-province',
  'henan',
  '河南省区',
  '默认省区，对应河南省全部数据',
  1,
  'ENABLED',
  now(),
  'seed',
  now(),
  'seed'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO sys_province_center (province, center, center_code, sort_order, status, created_at, updated_at)
  VALUES ('henan', '郑州', 'zz', 1, 'ENABLED', now(), now())
ON CONFLICT (province, center) DO NOTHING;

INSERT INTO sys_province_center (province, center, center_code, sort_order, status, created_at, updated_at)
  VALUES ('henan', '漯河', 'lh', 2, 'ENABLED', now(), now())
ON CONFLICT (province, center) DO NOTHING;

INSERT INTO sys_province_center (province, center, center_code, sort_order, status, created_at, updated_at)
  VALUES ('henan', '商丘', 'sq', 3, 'ENABLED', now(), now())
ON CONFLICT (province, center) DO NOTHING;

INSERT INTO sys_province_center (province, center, center_code, sort_order, status, created_at, updated_at)
  VALUES ('henan', '新乡', 'xx', 4, 'ENABLED', now(), now())
ON CONFLICT (province, center) DO NOTHING;

-- 双重保险：把 sys_user 所有空 province 补回 'henan'
UPDATE sys_user SET province = 'henan' WHERE province IS NULL OR province = '';

COMMIT;

-- =====================================================================
-- 🎉 SQL 执行完毕后，请在 backend 目录运行：
--    npx prisma generate
-- 然后启动后端：pnpm start:dev
-- =====================================================================
