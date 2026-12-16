import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../prisma/generated/client";
const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });
try {
  const rows = await prisma.$queryRawUnsafe(`SELECT migration_name, finished_at, rolled_back_at, applied_steps_count, LEFT(COALESCE(logs,''), 200) as logs FROM "_prisma_migrations" ORDER BY started_at DESC LIMIT 10`);
  console.log(JSON.stringify(rows, (k,v)=>typeof v==='bigint'?v.toString():v, 2));
} finally { await prisma.$disconnect(); }
