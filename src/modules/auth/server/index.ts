import "server-only";

import { cache } from "react";
import { prisma } from "@/src/shared/db";
import { isAuthConfigured, requireSession } from "./session";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const session = await requireSession();

  const user = await prisma.user.upsert({
    where: { email: session.email },
    update: {},
    create: { email: session.email, name: session.name },
    select: { id: true, email: true, name: true },
  });

  return user;
});

export { isAuthConfigured };
