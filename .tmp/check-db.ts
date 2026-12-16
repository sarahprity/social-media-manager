import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../prisma/generated/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL missing");

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
try {
  const tables = await prisma.$queryRawUnsafe(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name='analytics_snapshots'"
  );
  const migrations = await prisma.$queryRawUnsafe(
    `SELECT migration_name, finished_at, rolled_back_at, applied_steps_count, left(coalesce(logs,''),200) as logs
     FROM "_prisma_migrations" ORDER BY started_at DESC LIMIT 6`
  );
  console.log(JSON.stringify({ tables, migrations }, null, 2));
} finally {
  await prisma.$disconnect();
}
