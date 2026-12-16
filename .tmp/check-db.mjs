import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../prisma/generated/client/index.js';

const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
try {
  const tables = await prisma.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name='analytics_snapshots'");
  const mig = await prisma.$queryRawUnsafe("SELECT migration_name, finished_at, rolled_back_at, applied_steps_count, left(coalesce(logs,''),120) as logs FROM _prisma_migrations ORDER BY started_at DESC LIMIT 6");
  console.log(JSON.stringify({ tables, mig }, null, 2));
} finally {
  await prisma.$disconnect();
}
