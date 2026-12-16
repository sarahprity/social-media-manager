import "server-only";

import { prisma } from "@/src/shared/db";
import { verifyPasswordHash } from "@/src/modules/settings/lib/password";

export async function checkStoredOwnerPassword(email: string, password: string): Promise<{ hasCredential: boolean; ok: boolean }> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { ownerCredential: { select: { passwordHash: true } } },
  });
  if (!user?.ownerCredential) return { hasCredential: false, ok: false };
  return { hasCredential: true, ok: verifyPasswordHash(password, user.ownerCredential.passwordHash) };
}
