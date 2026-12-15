import "server-only";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { disconnectPlatformProfile, getPlatformProfileDir, getProfilesRoot, launchPlatformContext, verifyPlatformLogin } from "./playwright";
import { ALL_PLATFORMS, PLATFORM_CONFIGS, type Platform } from "../platform-config";
import type { AccountConnectionRecord } from "../types";

function isPlatform(v: string): v is Platform {
  return (ALL_PLATFORMS as string[]).includes(v);
}

export function parsePlatform(value: unknown): Platform {
  if (typeof value !== "string" || !isPlatform(value)) {
    throw new Error("Invalid platform.");
  }
  return value;
}

function getSystemBrowserCandidates(): string[] {
  return [
    process.env.PLAYWRIGHT_BROWSER_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter((v): v is string => Boolean(v && v.trim()));
}

function getChromiumPreflightError(): string | null {
  const executable = chromium.executablePath();
  if (fs.existsSync(executable)) return null;
  const hasSystem = getSystemBrowserCandidates().some((p) => { try { fs.accessSync(p); return true; } catch { return false; } });
  if (hasSystem) return null;
  return `No browser found for Playwright. Missing bundled Chromium (${executable}) and no system Chrome/Edge found. Run "npm run agent:playwright" or install Chrome/Edge.`;
}

export async function getAccountsForOwner(): Promise<AccountConnectionRecord[]> {
  const user = await getCurrentUser();
  const rows = await prisma.socialAccount.findMany({
    where: { userId: user.id },
    orderBy: [{ platform: "asc" }, { createdAt: "desc" }],
  });

  return ALL_PLATFORMS.map((platform) => {
    const row = rows.find((r) => r.platform === platform);
    const config = PLATFORM_CONFIGS[platform];
    return {
      platform,
      state: row?.status === "connected" ? "connected" : row?.status === "expired" ? "needs_reconnect" : "not_connected",
      accountId: row?.id ?? null,
      displayName: row?.displayName ?? null,
      handle: row?.handle ?? null,
      followerCount: row?.followerCount ?? 0,
      status: (row?.status as "connected" | "expired" | undefined) ?? null,
      lastVerifiedAt: row?.updatedAt?.toISOString() ?? null,
      profilePath: getPlatformProfileDir(platform),
      message: row ? null : config.notes,
    };
  });
}

export async function startConnect(platform: Platform): Promise<{ ok: boolean; message: string }> {
  await getCurrentUser();
  const preflight = getChromiumPreflightError();
  if (preflight) return { ok: false, message: preflight };

  const config = PLATFORM_CONFIGS[platform];
  const script = path.join(process.cwd(), "scripts", "browser-agent.ts");
  if (!fs.existsSync(script)) {
    return { ok: false, message: `Browser agent script not found: ${script}` };
  }

  const logDir = path.join(process.cwd(), ".local", "agent-logs");
  fs.mkdirSync(logDir, { recursive: true });
  const logPath = path.join(logDir, `${platform}.log`);
  const out = fs.openSync(logPath, "a");
  fs.writeFileSync(logPath, `[${new Date().toISOString()}] Starting connect for ${platform}\n`, { flag: "a" });

  const child = spawn(process.execPath, ["--import", "tsx", script, "connect", platform], {
    cwd: process.cwd(),
    detached: true,
    stdio: ["ignore", out, out],
    env: { ...process.env },
    windowsHide: false,
  });

  const spawnError = await new Promise<string | null>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, 1200);
    child.once("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(err.message);
    });
    child.once("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code && code !== 0) {
        try {
          const tail = fs.readFileSync(logPath, "utf8").trim().split(/\r?\n/).slice(-6).join(" | ");
          resolve(tail || `Browser agent exited with code ${code}.`);
        } catch {
          resolve(`Browser agent exited with code ${code}.`);
        }
      } else {
        resolve(null);
      }
    });
  });

  child.unref();
  try { fs.closeSync(out); } catch { /* ignore */ }

  if (spawnError) {
    return { ok: false, message: `Could not start browser agent for ${config.label}: ${spawnError}` };
  }

  return {
    ok: true,
    message: `Local browser agent started for ${config.label}. Complete login in the opened browser window, then return here and click "Verify connection". (Log: ${logPath})`,
  };
}

export async function verifyAndStoreConnection(platform: Platform): Promise<{ ok: boolean; message: string; record?: { displayName: string; handle: string } }> {
  const user = await getCurrentUser();
  const config = PLATFORM_CONFIGS[platform];
  const preflight = getChromiumPreflightError();
  if (preflight) return { ok: false, message: preflight };

  let context;
  try {
    context = await launchPlatformContext(platform, true);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Could not open browser profile for verification: ${msg}` };
  }
  try {
    const page = context.pages()[0] ?? await context.newPage();
    const result = await verifyPlatformLogin(platform, page);

    if (!result.verified) {
      await prisma.socialAccount.updateMany({
        where: { userId: user.id, platform },
        data: { status: "expired" },
      });
      const debug = process.env.ACCOUNT_VERIFY_DEBUG === "1" && result.profileUrl ? ` [debug url: ${result.profileUrl}]` : "";
      return { ok: false, message: `${result.reason}${debug}` };
    }

    const externalAccountId = result.handle || `${platform}-user`;
    const displayName = result.displayName || `${config.label} account`;
    const handle = result.handle || `${platform}-user`;

    await prisma.socialAccount.upsert({
      where: {
        userId_platform_externalAccountId: {
          userId: user.id,
          platform,
          externalAccountId,
        },
      },
      update: {
        displayName,
        handle,
        status: "connected",
        connectedAt: new Date(),
      },
      create: {
        userId: user.id,
        platform,
        externalAccountId,
        displayName,
        handle,
        status: "connected",
        followerCount: 0,
      },
    });

    await prisma.socialAccount.updateMany({
      where: { userId: user.id, platform, NOT: { externalAccountId } },
      data: { status: "expired" },
    });

    return { ok: true, message: result.reason, record: { displayName, handle } };
  } finally {
    await context.close();
  }
}

export async function disconnectAccount(platform: Platform): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  await prisma.socialAccount.updateMany({
    where: { userId: user.id, platform },
    data: { status: "expired" },
  });
  await disconnectPlatformProfile(platform);
  return { ok: true, message: `${PLATFORM_CONFIGS[platform].label} disconnected. Local browser profile removed.` };
}

export async function getProfileRootForDisplay(): Promise<string> {
  await getCurrentUser();
  return getProfilesRoot();
}

