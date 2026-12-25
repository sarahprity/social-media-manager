import "server-only";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import type { Platform, AccountConnectionRecord } from "../types";

function isPlatform(v: string): boolean {
  return ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"].includes(v);
}

function parsePlatform(value: unknown): Platform {
  if (typeof value !== "string" || !isPlatform(value as string)) {
    throw new Error("Invalid platform.");
  }
  return value as Platform;
}

const PLATFORM_LABELS: Record<Platform, string> = {
  facebook: "Facebook",
  x: "X",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
};

const PLATFORM_CONFIGS: Record<Platform, { label: string; loginUrl: string; homeUrl: string; notes: string }> = {
  facebook: { label: "Facebook", loginUrl: "https://www.facebook.com/login", homeUrl: "https://www.facebook.com/", notes: "Manual login in visible browser. We verify by checking a logged-in Facebook page after you confirm." },
  x: { label: "X", loginUrl: "https://x.com/i/flow/login", homeUrl: "https://x.com/home", notes: "Manual login in visible browser. We verify by checking the X home session after you confirm." },
  instagram: { label: "Instagram", loginUrl: "https://www.instagram.com/accounts/login/", homeUrl: "https://www.instagram.com/", notes: "Manual login in visible browser. We verify by checking an Instagram session after you confirm." },
  linkedin: { label: "LinkedIn", loginUrl: "https://www.linkedin.com/login", homeUrl: "https://www.linkedin.com/feed/", notes: "Manual login in visible browser. We verify by checking the LinkedIn feed session after you confirm." },
  tiktok: { label: "TikTok", loginUrl: "https://www.tiktok.com/login", homeUrl: "https://www.tiktok.com/", notes: "Manual login in visible browser. TikTok login detection can be limited; unverified sessions are not marked connected." },
  youtube: { label: "YouTube", loginUrl: "https://accounts.google.com/ServiceLogin?service=youtube", homeUrl: "https://studio.youtube.com/", notes: "Manual Google/YouTube login in visible browser. We verify by checking YouTube Studio access after you confirm." },
};

function getPlatformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform];
}

function getBrowserProfilesDir(): string {
  const envDir = process.env.BROWSER_PROFILES_DIR;
  if (envDir && envDir.trim()) return envDir.trim();
  return path.join(os.homedir(), ".social-studio", "browser-profiles");
}

function getProfilesRoot(): string {
  return getBrowserProfilesDir();
}

function getPlatformProfileDir(platform: Platform): string {
  return path.join(getProfilesRoot(), platform);
}

function getSystemBrowserCandidates(): string[] {
  const candidates: string[] = [
    process.env.PLAYWRIGHT_BROWSER_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter((v): v is string => Boolean(v && v.trim()));
  return candidates.filter((v) => fs.existsSync(v));
}

async function ensurePlaywright() {
  // Dynamic import - won't block initial page render on Vercel
  // @ts-ignore - dynamic import type
  const mp = await import("playwright");
  return mp;
}

function getChromiumPreflightError(chromium: any): string | null {
  try {
    const executable = chromium.executablePath();
    if (fs.existsSync(executable)) return null;
    const systemCandidates = getSystemBrowserCandidates();
    const hasSystem = systemCandidates.some((p) => { try { fs.accessSync(p); return true; } catch { return false; } });
    if (hasSystem) return null;
    return `No browser found for Playwright. Missing bundled Chromium (${executable}) and no system Chrome/Edge found. Run "npm run agent:playwright" or install Chrome/Edge.`;
  } catch {
    return "Could not check browser executable.";
  }
}

export async function getAccountsForOwner(): Promise<AccountConnectionRecord[]> {
  const user = await getCurrentUser();
  const rows = await prisma.socialAccount.findMany({
    where: { userId: user.id },
    orderBy: [{ platform: "asc" }, { createdAt: "desc" }],
  });

  return (["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"] as Platform[]).map((platform) => {
    const row = rows.find((r) => r.platform === platform);
    const config = PLATFORM_CONFIGS[platform];
    const state = row?.status === "connected" ? "connected" : row?.status === "expired" ? "needs_reconnect" : "not_connected";
    return {
      platform,
      state,
      accountId: row?.id ?? null,
      displayName: row?.displayName ?? null,
      handle: row?.handle ?? null,
      followerCount: row?.followerCount ?? 0,
      status: (row?.status as "connected" | "expired" | undefined) ?? null,
      lastVerifiedAt: row?.updatedAt?.toISOString() ?? null,
      profilePath: getPlatformProfileDir(platform),
      message: row ? null : config?.notes ?? "",
    } as AccountConnectionRecord;
  });
}

export async function startConnect(platform: Platform): Promise<{ ok: boolean; message: string }> {
  await getCurrentUser();
  const mp = await ensurePlaywright();
  const pw: any = mp;
  const chromium = pw.chromium;

  const preflight = getChromiumPreflightError(chromium);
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
  await getCurrentUser();
  const mp = await ensurePlaywright();
  const pw: any = mp;
  const chromium = pw.chromium;
  const launchPersistentContext = pw.launchPersistentContext;
  const verifyPlatformLogin = pw.verifyPlatformLogin;

  const config = PLATFORM_CONFIGS[platform];
  const preflight = getChromiumPreflightError(chromium);
  if (preflight) return { ok: false, message: preflight };

  let context;
  try {
    context = await launchPersistentContext(getPlatformProfileDir(platform), { headless: false, viewport: { width: 1280, height: 800 }, args: ["--disable-blink-features=AutomationControlled"] });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `Could not open browser profile for verification: ${msg}` };
  }
  try {
    const page = context.pages()[0] ?? await context.newPage();
    const result = await verifyPlatformLogin(platform, page);

    if (!result.verified) {
      await prisma.socialAccount.updateMany({
        where: { userId: (await getCurrentUser()).id, platform },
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
          userId: (await getCurrentUser()).id,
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
        userId: (await getCurrentUser()).id,
        platform,
        externalAccountId,
        displayName,
        handle,
        status: "connected",
        followerCount: 0,
      },
    });

    await prisma.socialAccount.updateMany({
      where: { userId: (await getCurrentUser()).id, platform, NOT: { externalAccountId } },
      data: { status: "expired" },
    });

    return { ok: true, message: result.reason, record: { displayName, handle } };
  } finally {
    await context.close();
  }
}

export async function disconnectAccount(platform: Platform): Promise<{ ok: boolean; message: string }> {
  await getCurrentUser();
  const mp = await ensurePlaywright();
  const pw: any = mp;
  const chromium = pw.chromium;
  const disconnectPlatformProfile = pw.disconnectPlatformProfile;

  const config = PLATFORM_CONFIGS[platform];
  await prisma.socialAccount.updateMany({
    where: { userId: (await getCurrentUser()).id, platform },
    data: { status: "expired" },
  });
  await disconnectPlatformProfile(platform);
  return { ok: true, message: `${config.label} disconnected. Local browser profile removed.` };
}

export async function getProfileRootForDisplay(): Promise<string> {
  await getCurrentUser();
  return getProfilesRoot();
}

export async function disconnectPlatformProfile(platform: Platform): Promise<void> {
  const dir = getPlatformProfileDir(platform);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const ALL_PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];

export { parsePlatform, getPlatformLabel };