// 先查出所有表的 owner，并改为 prisma_user
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  try {
    const rows = await prisma.$queryRawUnsafe(`
      SELECT tablename, tableowner FROM pg_tables
      WHERE schemaname='public' ORDER BY tablename
    `);
    console.log('当前表 owner:');
    console.table(rows);
    for (const r of rows) {
      if (r.tableowner !== 'prisma_user') {
        try {
          await prisma.$executeRawUnsafe(`ALTER TABLE "${r.tablename}" OWNER TO prisma_user`);
          console.log(`  ✓ ALTER TABLE "${r.tablename}" OWNER TO prisma_user`);
        } catch (e) {
          console.log(`  ✗ 失败: ${r.tablename} - ${e.message?.slice(0, 100)}`);
        }
      }
    }
    console.log('\n修正后:');
    const rows2 = await prisma.$queryRawUnsafe(`
      SELECT tablename, tableowner FROM pg_tables
      WHERE schemaname='public' ORDER BY tablename
    `);
    console.table(rows2);
  } catch (e) { console.error(e); }
  finally { await prisma.$disconnect(); }
})();
