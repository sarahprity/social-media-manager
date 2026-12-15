import "server-only";

import path from "node:path";
import fs from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright";
import { PLATFORM_CONFIGS, type Platform } from "../platform-config";

export type VerificationResult = {
  verified: boolean;
  displayName: string | null;
  handle: string | null;
  profileUrl: string | null;
  reason: string;
};

export function getProfilesRoot(): string {
  return path.join(process.cwd(), ".local", "browser-profiles");
}

export function getPlatformProfileDir(platform: Platform): string {
  return path.join(getProfilesRoot(), platform);
}

export async function ensureProfileDir(platform: Platform): Promise<string> {
  const dir = getPlatformProfileDir(platform);
  await fs.mkdir(dir, { recursive: true });
  return dir;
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

export async function launchPlatformContext(platform: Platform, headless = false): Promise<BrowserContext> {
  const userDataDir = await ensureProfileDir(platform);
  const base = {
    headless,
    viewport: { width: 1280, height: 800 },
    args: ["--disable-blink-features=AutomationControlled"],
  };

  try {
    return await chromium.launchPersistentContext(userDataDir, base);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const missing = /Executable doesn't exist|playwright install/i.test(message);
    if (!missing) throw err;

    for (const executablePath of getSystemBrowserCandidates()) {
      try {
        await fs.access(executablePath);
      } catch {
        continue;
      }
      return await chromium.launchPersistentContext(userDataDir, { ...base, executablePath });
    }

    throw new Error(
      `Playwright browser launch failed: ${message}. Install Playwright Chromium with "npm run agent:playwright" or set PLAYWRIGHT_BROWSER_PATH to an installed Chrome/Edge executable.`,
    );
  }
}

async function safeText(locator: ReturnType<Page["locator"]>): Promise<string | null> {
  try {
    const first = locator.first();
    if ((await first.count()) === 0) return null;
    const text = (await first.innerText({ timeout: 1500 })).trim();
    return text || null;
  } catch {
    return null;
  }
}

async function safeAttr(locator: ReturnType<Page["locator"]>, attr: string): Promise<string | null> {
  try {
    const first = locator.first();
    if ((await first.count()) === 0) return null;
    const value = (await first.getAttribute(attr, { timeout: 1500 }))?.trim();
    return value || null;
  } catch {
    return null;
  }
}

export async function verifyPlatformLogin(platform: Platform, page: Page): Promise<VerificationResult> {
  const config = PLATFORM_CONFIGS[platform];
  await page.goto(config.homeUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(1500);
  const url = page.url();

  if (platform === "facebook") {
    const currentUrl = url;
    const onLoginUrl = /facebook\.com\/(login|recover|cookie)/i.test(currentUrl);
    const onCheckpoint = /facebook\.com\/(checkpoint|two_step_verification|login\/device-based)/i.test(currentUrl);
    const hasLoginForm = (await page.locator('input[name="email"], #email, input[name="pass"], form[action*="/login"]').count()) > 0;
    const cookies = await page.context().cookies(["https://www.facebook.com", "https://facebook.com"]);
    const hasCUser = cookies.some((c) => c.name === "c_user" && Boolean(c.value));
    const hasXs = cookies.some((c) => c.name === "xs" && Boolean(c.value));
    const hasSessionCookie = hasCUser && hasXs;
    const profileLink = page.locator('[aria-label="Your profile"], [aria-label="Profile"][role="link"], a[aria-label*="Profile" i][href*="facebook.com/"]').first();
    const accountMenu = page.locator('[aria-label="Account"], [aria-label="Account controls and settings"], [role="navigation"]').first();
    const hasProfileUi = (await profileLink.count()) > 0 || (await accountMenu.count()) > 0;
    const name = (await safeAttr(page.locator('[aria-label="Your profile"], [aria-label="Profile"]'), "aria-label"))
      || (await safeText(page.locator('[role="banner"] [role="button"] span, [role="navigation"] a[role="link"] span')))
      || null;

    if (onCheckpoint) {
      return { verified: false, displayName: null, handle: null, profileUrl: currentUrl, reason: `Facebook security checkpoint detected (${currentUrl}). Complete the check in the browser, then verify again.` };
    }
    if (onLoginUrl || (hasLoginForm && !hasSessionCookie)) {
      return { verified: false, displayName: null, handle: null, profileUrl: currentUrl, reason: `Facebook login not detected (landed on ${currentUrl}). Log in manually, close the browser, then verify again.` };
    }
    if (hasSessionCookie && !onLoginUrl && !onCheckpoint) {
      const href = await safeAttr(profileLink, "href");
      let handle = "facebook-user";
      if (href) {
        try {
          const p = new URL(href, "https://www.facebook.com").pathname.replace(/^\/+|\/+$/g, "");
          if (p && !["home.php", "profile.php"].includes(p)) handle = p;
        } catch { /* ignore */ }
      }
      if (handle === "facebook-user") {
        const cUser = cookies.find((c) => c.name === "c_user" && c.value)?.value;
        if (cUser) handle = `id-${cUser}`;
      }
      const displayName = name && !["Profile", "Your profile", "Account"].includes(name) ? name : "Facebook account";
      return { verified: true, displayName, handle, profileUrl: href || currentUrl, reason: "Facebook session detected (logged-in cookies present)." };
    }
    if (hasProfileUi && !hasLoginForm) {
      return { verified: false, displayName: null, handle: null, profileUrl: currentUrl, reason: `Facebook page loaded but login could not be confirmed (no session cookies found at ${currentUrl}). Close browser after login, then verify again.` };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: currentUrl, reason: `Could not confirm an active Facebook login session (url: ${currentUrl}). Complete login, close the browser, then verify again.` };
  }

  if (platform === "x") {
    const onLogin = /x\.com\/(i\/flow\/login|login)/i.test(url);
    const profile = page.locator('a[data-testid="AppTabBar_Profile_Link"]');
    const hasProfile = (await profile.count()) > 0;
    if (!onLogin && hasProfile) {
      const href = await safeAttr(profile, "href");
      const handle = href?.replace(/^\//, "") || null;
      const name = (await safeAttr(profile, "aria-label"))?.replace(/^Profile$/i, handle ?? "X account") || handle || "X account";
      return { verified: true, displayName: name, handle: handle ? `@${handle}` : "@x-user", profileUrl: href ? `https://x.com${href}` : url, reason: "X session detected." };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: url, reason: onLogin ? "X login page detected (not signed in)." : "Could not confirm an active X login session." };
  }

  if (platform === "instagram") {
    const onLogin = /instagram\.com\/accounts\/login/i.test(url);
    const profile = page.locator('a[href^="/"] img[alt*="profile picture"], a[href*="/accounts/edit/"]');
    const hasProfile = (await profile.count()) > 0;
    if (!onLogin && hasProfile) {
      const handle = await page.evaluate(() => {
        const meta = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "";
        const m = meta.match(/\(@([^)]+)\)/);
        return m?.[1] ?? null;
      }).catch(() => null);
      return { verified: true, displayName: handle ? `@${handle}` : "Instagram account", handle: handle ? `@${handle}` : "instagram-user", profileUrl: handle ? `https://www.instagram.com/${handle}/` : url, reason: "Instagram session detected." };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: url, reason: onLogin ? "Instagram login page detected (not signed in)." : "Could not confirm an active Instagram login session." };
  }

  if (platform === "linkedin") {
    const onLogin = /linkedin\.com\/(login|checkpoint|uas\/login)/i.test(url);
    const avatar = page.locator('img.global-nav__me-photo, a[href*="/in/"]');
    const hasProfile = (await avatar.count()) > 0;
    if (!onLogin && hasProfile) {
      const name = (await safeText(page.locator('.global-nav__me-photo[alt], .t-16.t-black.t-bold'))) || "LinkedIn account";
      const href = await safeAttr(page.locator('a.global-nav__primary-link-me-menu-trigger, a[href*="/in/"]').first(), "href");
      const handleMatch = href?.match(/\/in\/([^/?#]+)/);
      const handle = handleMatch ? `in/${handleMatch[1]}` : "linkedin-user";
      return { verified: true, displayName: name, handle, profileUrl: href ?? url, reason: "LinkedIn session detected." };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: url, reason: onLogin ? "LinkedIn login page detected (not signed in)." : "Could not confirm an active LinkedIn login session." };
  }

  if (platform === "tiktok") {
    const onLogin = /tiktok\.com\/login/i.test(url);
    const avatar = page.locator('[data-e2e="profile-icon"], a[href*="/@"], [data-e2e="nav-profile"]');
    const hasProfile = (await avatar.count()) > 0;
    if (!onLogin && hasProfile) {
      const href = await safeAttr(page.locator('a[href*="/@"]').first(), "href");
      const handleMatch = href?.match(/@([^/?#]+)/);
      const handle = handleMatch ? `@${handleMatch[1]}` : "tiktok-user";
      return { verified: true, displayName: handle, handle, profileUrl: href ?? url, reason: "TikTok session detected (limited verification)." };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: url, reason: onLogin ? "TikTok login page detected (not signed in)." : "No active TikTok login detected. TikTok verification can be limited by platform restrictions." };
  }

  if (platform === "youtube") {
    const onLogin = /accounts\.google\.com\/(ServiceLogin|v3\/signin)/i.test(url);
    const studio = /studio\.youtube\.com/.test(url);
    const avatar = page.locator('#avatar-btn, ytcp-topbar button#avatar-btn, img.yt-img-shadow');
    const hasAvatar = (await avatar.count()) > 0;
    if (!onLogin && (studio || hasAvatar)) {
      const name = (await safeText(page.locator('#entity-name, ytcp-entity-page-header #entity-name'))) || "YouTube channel";
      return { verified: true, displayName: name, handle: "youtube-channel", profileUrl: url, reason: "YouTube Studio session detected." };
    }
    return { verified: false, displayName: null, handle: null, profileUrl: url, reason: onLogin ? "Google/YouTube login page detected (not signed in)." : "Could not confirm an active YouTube/Google session." };
  }

  return { verified: false, displayName: null, handle: null, profileUrl: null, reason: "Unsupported platform." };
}

export async function disconnectPlatformProfile(platform: Platform): Promise<void> {
  const dir = getPlatformProfileDir(platform);
  await fs.rm(dir, { recursive: true, force: true });
}

