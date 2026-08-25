// 迁移后校验脚本：一键验证所有 schema 是否对齐 Prisma schema
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const pass = (msg) => console.log('  ✓', msg);
const fail = (msg) => { console.log('  ✗', msg); process.exitCode = 1; };

const hasColumn = async (table, col) => {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT 1 FROM information_schema.columns
    WHERE table_name=$1::text AND column_name=$2::text
  `, table, col);
  return rows.length > 0;
};

const hasTable = async (table) => {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name=$1::text
  `, table);
  return rows.length > 0;
};

const run = async () => {
  console.log('1. 检查基础表存在');
  (await hasTable('sys_province'))        ? pass('sys_province 表存在')       : fail('sys_province 表不存在');
  (await hasTable('sys_province_center')) ? pass('sys_province_center 表存在'): fail('sys_province_center 表不存在');

  console.log('\n2. 检查所有新增 province 列');
  for (const t of [
    'sys_user','employee','talent_review','progress_board','talent_training',
    'talent_appointment','talent_elimination','new_student_entry','indicator_setting','dashboard_target'
  ]) {
    (await hasColumn(t, 'province'))
      ? pass(`${t}.province 存在`)
      : fail(`${t}.province 不存在！`);
  }

  console.log('\n3. active_student_count 是否为新规范化结构');
  for (const c of ['province','center','count']) {
    (await hasColumn('active_student_count', c))
      ? pass(`active_student_count.${c} 存在`)
      : fail(`active_student_count.${c} 不存在（说明宽表转规范化未成功）`);
  }
  // 验证旧列已删除
  for (const c of ['郑州','漯河','商丘','新乡','全部']) {
    (await hasColumn('active_student_count', c))
      ? fail(`active_student_count 仍存在旧列 "${c}"！`)
      : pass(`active_student_count 已无旧列 "${c}"`);
  }

  console.log('\n4. selection_date 新列名');
  (await hasColumn('selection_date', 'selection_date'))
    ? pass('selection_date.selection_date 存在')
    : fail('selection_date.selection_date 不存在（仍使用旧列名 date？）');

  console.log('\n5. 种子数据检查');
  const provinces = await prisma.$queryRawUnsafe(`SELECT code, name FROM sys_province`);
  if (provinces.length > 0) pass(`sys_province 有 ${provinces.length} 条数据：` + JSON.stringify(provinces));
  else fail('sys_province 空！请执行 seed_province.js');

  const centers = await prisma.$queryRawUnsafe(`SELECT province, center, center_code FROM sys_province_center ORDER BY sort_order`);
  if (centers.length > 0) pass(`sys_province_center 有 ${centers.length} 条数据：` + JSON.stringify(centers));
  else fail('sys_province_center 空！请执行 seed_province.js');

  console.log('\n6. 快速用 Prisma 访问各表（验证类型 + 查询通）');
  try {
    await prisma.sysProvince.findFirst(); pass('prisma.sysProvince 查询 OK');
  } catch (e) { fail('prisma.sysProvince 报错: ' + e.message); }
  try {
    await prisma.sysProvinceCenter.findFirst(); pass('prisma.sysProvinceCenter 查询 OK');
  } catch (e) { fail('prisma.sysProvinceCenter 报错: ' + e.message); }
  try {
    await prisma.sysUser.findFirst({ select: { province: true } }); pass('sysUser.province 查询 OK');
  } catch (e) { fail('sysUser.province 报错: ' + e.message); }

  console.log('\n' + (process.exitCode ? '❌ 有项目校验不通过，请查看上面 ✗ 标记' : '✅ 全部校验通过！'));
};

run()
  .catch(e => { console.error('FATAL:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
