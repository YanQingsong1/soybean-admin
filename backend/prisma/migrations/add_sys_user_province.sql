-- =====================================================================
-- 多省区权限模型升级 SQL（SysUserProvince 多对多 + 把老 sys_user.province 自动迁移为分配数据）
-- 执行方式：在 prisma_dev 数据库里整段执行（幂等，可重复运行）
-- 执行完成后：npx prisma generate
-- =====================================================================

BEGIN;

-- 1. 创建 sys_user_province 表（如不存在）
CREATE TABLE IF NOT EXISTS sys_user_province (
    id         SERIAL       PRIMARY KEY,
    user_id    VARCHAR(100) NOT NULL,
    province   VARCHAR(50)  NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT now()
);
ALTER TABLE sys_user_province OWNER TO prisma_user;
ALTER SEQUENCE sys_user_province_id_seq OWNER TO prisma_user;

-- 2. 唯一约束 + 索引（幂等）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'sys_user_province_unique'
    ) THEN
        ALTER TABLE sys_user_province
          ADD CONSTRAINT sys_user_province_unique UNIQUE (user_id, province);
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_sys_user_province_province ON sys_user_province(province);

-- 3. 迁移：为每个没有 sys_user_province 记录的 sys_user，按 sys_user.province 字段插入一条默认省区分配
INSERT INTO sys_user_province (user_id, province)
  SELECT u.id, COALESCE(NULLIF(u.province, ''), 'henan')
  FROM sys_user u
  WHERE NOT EXISTS (
    SELECT 1 FROM sys_user_province up WHERE up.user_id = u.id
  );

COMMIT;

-- 说明：
--  - 新增/修改用户省区分配：通过用户管理页传 provinces 数组，后端先删后建
--  - 新建用户：自动把 provinces 数组（或单独 province 字段作为单值）写入 sys_user_province
