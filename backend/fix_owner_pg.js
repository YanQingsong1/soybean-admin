// 以 postgres 超级用户修改表 owner，再执行 schema 升级
const { PrismaClient } = require('@prisma/client');

// 构造 postgres 超级用户连接 URL（无密码的话 password 段可省略，使用数据库相同信息）
const baseURL = process.env.DATABASE_URL
  .replace('prisma_user', 'postgres')
  .replace(':prisma123@', ':postgres@'); // 如果 postgres 密码不同，这里要调整
console.log('尝试使用连接:', baseURL.replace(/\/\/postgres:.*?@/, '//postgres:***@'));

const prisma = new PrismaClient({ datasources: { db: { url: baseURL } } });

const fixOwner = async () => {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT tablename, tableowner FROM pg_tables
    WHERE schemaname='public' AND tableowner <> 'prisma_user'
    ORDER BY tablename
  `);
  for (const r of rows) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "${r.tablename}" OWNER TO prisma_user`);
    console.log(`  ALTER "${r.tablename}" owner -> prisma_user`);
  }
  // 还要修正 sequence 的 owner
  const seqs = await prisma.$queryRawUnsafe(`
    SELECT sequence_name, sequenceowner FROM pg_sequences
    WHERE schemaname='public' AND sequenceowner <> 'prisma_user'
  `);
  for (const s of seqs) {
    try {
      await prisma.$executeRawUnsafe(`ALTER SEQUENCE "${s.sequence_name}" OWNER TO prisma_user`);
      console.log(`  ALTER "${s.sequence_name}" seq owner -> prisma_user`);
    } catch (e) {
      console.log('  seq err:', s.sequence_name, e.message?.slice(0, 60));
    }
  }
};

const grantPrivileges = async () => {
  // 额外保险：授予 prisma_user 所有表/序列的全部权限
  await prisma.$executeRawUnsafe(`
    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO prisma_user
  `);
  await prisma.$executeRawUnsafe(`
    GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO prisma_user
  `);
  console.log('  GRANT ALL ON TABLES/SEQUENCES to prisma_user');
};

fixOwner()
  .then(() => grantPrivileges())
  .then(() => console.log('owner 修正完成'))
  .catch(e => { console.error('ERR:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
