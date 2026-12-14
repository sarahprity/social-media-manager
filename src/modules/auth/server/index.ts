import "server-only";

import { cache } from "react";
import { prisma } from "@/src/shared/db";
import { getOwnerConfig, isAuthConfigured, requireSession } from "./session";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const session = await requireSession();
  const owner = getOwnerConfig();

  const user = await prisma.user.upsert({
    where: { email: owner.email },
    update: { name: owner.name },
    create: { email: owner.email, name: owner.name },
    select: { id: true, email: true, name: true },
  });

  if (session.email.toLowerCase() !== user.email.toLowerCase()) {
    throw new Error("Unauthorized.");
  }

  return user;
});

export { isAuthConfigured };
