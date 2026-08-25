-- =============================================
-- 重置角色菜单权限
-- 数据库: PostgreSQL
-- 说明: 修复 assign-routes bug 导致的菜单权限错乱
-- =============================================

-- 1. 清空所有角色菜单权限
DELETE FROM "sys_role_menu";

-- =============================================
-- 2. 恢复超级管理员 (role_id='1', ROLE_SUPER)
--    种子数据 + 实际使用的完整菜单
-- =============================================
INSERT INTO "sys_role_menu" ("role_id", "menu_id", "domain") VALUES
('1', 50, 'built-in'),   -- home 首页
('1', 51, 'built-in'),   -- access-key 访问密钥
('1', 52, 'built-in'),   -- log 日志目录
('1', 54, 'built-in'),   -- manage 管理目录
('1', 62, 'built-in'),   -- manage_menu 菜单管理
('1', 63, 'built-in'),   -- manage_role 角色管理
('1', 64, 'built-in'),   -- manage_user 用户管理
('1', 65, 'built-in'),   -- manage_user-detail
('1', 71, 'built-in'),   -- log_login 登录日志
('1', 72, 'built-in');   -- log_operation 操作日志

-- =============================================
-- 3. 恢复管理员 (role_id='2', ROLE_ADMIN)
--    基于 2026-08-22 最后一次正确配置 (27 个菜单)
-- =============================================
INSERT INTO "sys_role_menu" ("role_id", "menu_id", "domain") VALUES
('2', 71, 'built-in'),   -- log_login 登录日志
('2', 72, 'built-in'),   -- log_operation 操作日志
('2', 50, 'built-in'),   -- home 首页
('2', 51, 'built-in'),   -- access-key 访问密钥
('2', 52, 'built-in'),   -- log 日志目录
('2', 54, 'built-in'),   -- manage 管理目录
('2', 62, 'built-in'),   -- manage_menu 菜单管理
('2', 63, 'built-in'),   -- manage_role 角色管理
('2', 64, 'built-in'),   -- manage_user 用户管理
('2', 65, 'built-in'),   -- manage_user-detail
('2', 11, 'built-in'),   -- 登录页
('2', 12, 'built-in'),   -- 403
('2', 13, 'built-in'),   -- 404
('2', 14, 'built-in'),   -- 500
('2', 16, 'built-in'),   -- iframe
('2', 17, 'built-in'),   -- 仪表盘
('2', 18, 'built-in'),   -- 学生管理
('2', 19, 'built-in'),   -- 在职学生
('2', 20, 'built-in'),   -- 离职学生
('2', 21, 'built-in'),   -- 新建录入
('2', 22, 'built-in'),   -- 就业信息
('2', 24, 'built-in'),   -- 教师管理
('2', 35, 'built-in'),   -- 员工管理
('2', 38, 'built-in'),   -- 人才评审
('2', 39, 'built-in'),   -- 人才任命
('2', 40, 'built-in'),   -- 进度看板
('2', 41, 'built-in');   -- 省区管理

-- =============================================
-- 验证: 执行后确认数据
-- =============================================
-- SELECT role_id, menu_id, domain FROM "sys_role_menu" ORDER BY role_id, menu_id;
