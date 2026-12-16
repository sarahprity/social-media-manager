"use server";

import { redirect } from "next/navigation";
import {
  clearSessionCookie,
  createOwnerSession,
  isAuthConfigured,
  setSessionCookie,
  verifyOwnerCredentials,
} from "./session";

export type LoginState = { error?: string };

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  if (!isAuthConfigured()) {
    return { error: "Owner login is not configured. Set OWNER_EMAIL, OWNER_PASSWORD, and SESSION_SECRET." };
  }

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!(await verifyOwnerCredentials(email, password))) {
    return { error: "Invalid email or password." };
  }

  await setSessionCookie(createOwnerSession());
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
