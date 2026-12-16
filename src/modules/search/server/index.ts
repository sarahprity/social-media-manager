import "server-only";

import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { searchGlobalForUser as runSearch, type GlobalSearchResult } from "../lib/query";

export type { GlobalSearchResult } from "../lib/query";

export async function searchGlobal(query: string, limitPerGroup = 8): Promise<GlobalSearchResult[]> {
  const user = await getCurrentUser();
  return runSearch(prisma, user.id, query, limitPerGroup);
}
