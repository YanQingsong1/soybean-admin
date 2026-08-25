// 种子数据：默认省区 henan + 4 中心配置
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const run = async () => {
  const now = new Date();

  // 1. 插入或更新 sys_province
  await prisma.$executeRawUnsafe(`
    INSERT INTO sys_province (id, code, name, description, sort_order, status, created_at, created_by, updated_at, updated_by)
    VALUES (
      'henan-province',
      'henan',
      '河南省区',
      '默认省区，对应河南省全部数据',
      1,
      'ENABLED',
      $1::timestamp,
      'seed',
      $1::timestamp,
      'seed'
    )
    ON CONFLICT (code) DO NOTHING
  `, now);
  console.log('✅ sys_province: henan (河南省区)');

  // 2. 插入或更新 sys_province_center
  const centers = [
    ['郑州', 'zz', 1],
    ['漯河', 'lh', 2],
    ['商丘', 'sq', 3],
    ['新乡', 'xx', 4],
  ];
  for (const [name, code, sort] of centers) {
    await prisma.$executeRawUnsafe(`
      INSERT INTO sys_province_center (province, center, center_code, sort_order, status, created_at, updated_at)
      VALUES ('henan', $1::text, $2::text, $3::integer, 'ENABLED', $4::timestamp, $4::timestamp)
      ON CONFLICT (province, center) DO NOTHING
    `, name, code, sort, now);
    console.log(`✅ sys_province_center: henan -> ${name} (${code})`);
  }

  // 3. 确认所有 sys_user 都有默认 province（防止之前的行是 NULL，虽然我们有 DEFAULT，但双重保险）
  const affected = await prisma.$executeRawUnsafe(`
    UPDATE sys_user SET province='henan' WHERE province IS NULL OR province=''
  `);
  console.log(`✅ 修正 ${affected} 条 sys_user province 为空的行`);

  console.log('\n种子数据初始化完成 🎉');
};

run()
  .catch(e => { console.error('FATAL:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
