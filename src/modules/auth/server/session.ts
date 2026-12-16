import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { checkStoredOwnerPassword } from "./credential";


const SESSION_COOKIE = "sm_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type AuthSession = {
  email: string;
  name: string;
  expiresAt: number;
};

type SessionPayload = AuthSession & { v: 1 };

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getSessionSecret(): string {
  return getRequiredEnv("SESSION_SECRET");
}

export function getOwnerConfig() {
  const email = getRequiredEnv("OWNER_EMAIL").trim().toLowerCase();
  const password = getRequiredEnv("OWNER_PASSWORD");
  const name = process.env.OWNER_NAME?.trim() || "Owner";
  return { email, password, name };
}

function sign(value: string): string {
  return createHmac("sha256", getSessionSecret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export function createSessionToken(session: AuthSession): string {
  const payload: SessionPayload = { ...session, v: 1 };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined, now: number): AuthSession | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  if (!safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (parsed.v !== 1) return null;
    if (typeof parsed.email !== "string" || typeof parsed.name !== "string" || typeof parsed.expiresAt !== "number") {
      return null;
    }
    if (parsed.expiresAt <= now) return null;
    return { email: parsed.email, name: parsed.name, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<AuthSession | null> {
  await connection();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, Date.now());
}

export async function requireSession(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function setSessionCookie(session: AuthSession): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function createOwnerSession(): AuthSession {
  const owner = getOwnerConfig();
  return {
    email: owner.email,
    name: owner.name,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
}

export async function verifyOwnerCredentials(email: string, password: string): Promise<boolean> {
  const owner = getOwnerConfig();
  if (!safeEqual(email.trim().toLowerCase(), owner.email)) return false;
  const stored = await checkStoredOwnerPassword(owner.email, password);
  if (safeEqual(password, owner.password) && !stored.hasCredential) return true;
  return stored.ok;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.OWNER_EMAIL && process.env.OWNER_PASSWORD && process.env.SESSION_SECRET);
}
