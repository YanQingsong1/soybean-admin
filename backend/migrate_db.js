// 将现有数据库 schema 升级为含 province 字段 + 规范化表结构
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const run = async () => {
  console.log('Step 1: 给所有缺少的表加 province 列');
  const alterStatements = [
    // sys_user.province
    `ALTER TABLE IF EXISTS sys_user ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // employee.province
    `ALTER TABLE IF EXISTS employee ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // talent_review
    `ALTER TABLE IF EXISTS talent_review ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // progress_board
    `ALTER TABLE IF EXISTS progress_board ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // talent_training
    `ALTER TABLE IF EXISTS talent_training ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // talent_appointment
    `ALTER TABLE IF EXISTS talent_appointment ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // talent_elimination
    `ALTER TABLE IF EXISTS talent_elimination ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // new_student_entry
    `ALTER TABLE IF EXISTS new_student_entry ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // indicator_setting
    `ALTER TABLE IF EXISTS indicator_setting ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
    // dashboard_target
    `ALTER TABLE IF EXISTS dashboard_target ADD COLUMN IF NOT EXISTS province VARCHAR(50) NOT NULL DEFAULT 'henan'`,
  ];
  for (const sql of alterStatements) {
    console.log('  -', sql.slice(0, 80) + (sql.length > 80 ? '...' : ''));
    await prisma.$executeRawUnsafe(sql);
  }

  console.log('Step 2: active_student_count 从宽表转换为规范化结构');
  // 2.1 重命名旧表
  await prisma.$executeRawUnsafe(`ALTER TABLE active_student_count RENAME TO active_student_count_old`);
  // 2.2 新建规范化表
  await prisma.$executeRawUnsafe(`
    CREATE TABLE active_student_count (
      id SERIAL PRIMARY KEY,
      date TIMESTAMP NOT NULL,
      province VARCHAR(50) NOT NULL DEFAULT 'henan',
      center VARCHAR(100) NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT now()
    )
  `);
  // 2.3 迁移数据：每个中心一列 -> 每个中心一行
  const centers = ['郑州', '漯河', '商丘', '新乡', '全部'];
  for (const c of centers) {
    const affected = await prisma.$executeRawUnsafe(`
      INSERT INTO active_student_count (date, province, center, count, created_at)
      SELECT date, 'henan', '${c}', COALESCE("${c}", 0), created_at
      FROM active_student_count_old
    `);
    console.log(`  - center=${c} 行数=${affected}`);
  }
  // 2.4 加唯一约束
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX active_student_count_unique
    ON active_student_count (date, province, center)
  `);
  // 2.5 删除旧表
  await prisma.$executeRawUnsafe(`DROP TABLE active_student_count_old`);
  // 2.6 重置 ID 序列
  await prisma.$executeRawUnsafe(`
    SELECT setval(
      pg_get_serial_sequence('active_student_count', 'id'),
      COALESCE(MAX(id), 1)
    ) FROM active_student_count
  `);

  console.log('Step 3: 修正 selection_date 列名 date -> selection_date');
  const selectionCols = await prisma.$queryRawUnsafe(`
    SELECT column_name FROM information_schema.columns
    WHERE table_name='selection_date' AND column_name='selection_date'
  `);
  if (selectionCols.length === 0) {
    await prisma.$executeRawUnsafe(`ALTER TABLE selection_date RENAME COLUMN date TO selection_date`);
    console.log('  - renamed date -> selection_date');
  }
  const updatedCol = await prisma.$queryRawUnsafe(`
    SELECT column_name FROM information_schema.columns
    WHERE table_name='selection_date' AND column_name='updated_at'
  `);
  if (updatedCol.length === 0) {
    await prisma.$executeRawUnsafe(`ALTER TABLE selection_date ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT now()`);
    console.log('  - added updated_at column');
  }

  console.log('Step 4: 创建 sys_province 表');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS sys_province (
      id VARCHAR(100) PRIMARY KEY,
      code VARCHAR(50) NOT NULL UNIQUE,
      name VARCHAR(100) NOT NULL,
      description TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'ENABLED',
      created_at TIMESTAMP NOT NULL DEFAULT now(),
      created_by VARCHAR(50),
      updated_at TIMESTAMP,
      updated_by VARCHAR(50)
    )
  `);

  console.log('Step 5: 创建 sys_province_center 表');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS sys_province_center (
      id SERIAL PRIMARY KEY,
      province VARCHAR(50) NOT NULL,
      center VARCHAR(100) NOT NULL,
      center_code VARCHAR(50),
      sort_order INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(20) NOT NULL DEFAULT 'ENABLED',
      created_at TIMESTAMP NOT NULL DEFAULT now(),
      updated_at TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS sys_province_center_unique
    ON sys_province_center (province, center)
  `);

  console.log('Step 6: 调整 dashboard_target 唯一约束（新增 province）');
  // 先尝试删除旧的唯一索引（若存在），再重新建立含 province 的
  try {
    await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS dashboard_target_unique`);
    console.log('  - dropped old dashboard_target_unique');
  } catch (e) {
    console.log('  - no old index to drop:', e.message?.slice(0, 80));
  }
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX dashboard_target_unique
    ON dashboard_target (view_type, period_key, center, province)
  `);

  console.log('Done. Database schema upgraded successfully.');
};

run()
  .catch(e => { console.error('FATAL:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
