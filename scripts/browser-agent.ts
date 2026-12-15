import "dotenv/config";
import { chromium, type BrowserContext } from "playwright";
import fs from "node:fs/promises";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient, type Prisma } from "../prisma/generated/client";

type Platform = "facebook" | "x" | "tiktok" | "instagram" | "linkedin" | "youtube";

const CONFIG: Record<Platform, { label: string; loginUrl: string; homeUrl: string }> = {
  facebook: { label: "Facebook", loginUrl: "https://www.facebook.com/login", homeUrl: "https://www.facebook.com/" },
  x: { label: "X", loginUrl: "https://x.com/i/flow/login", homeUrl: "https://x.com/home" },
  instagram: { label: "Instagram", loginUrl: "https://www.instagram.com/accounts/login/", homeUrl: "https://www.instagram.com/" },
  linkedin: { label: "LinkedIn", loginUrl: "https://www.linkedin.com/login", homeUrl: "https://www.linkedin.com/feed/" },
  tiktok: { label: "TikTok", loginUrl: "https://www.tiktok.com/login", homeUrl: "https://www.tiktok.com/" },
  youtube: { label: "YouTube", loginUrl: "https://accounts.google.com/ServiceLogin?service=youtube", homeUrl: "https://studio.youtube.com/" },
};

function usage(): never {
  console.log("Usage: npm run agent -- connect <facebook|x|tiktok|instagram|linkedin|youtube>");
  console.log("       npm run agent -- open <platform>");
  console.log("       npm run agent -- publish <jobId>");
  process.exit(1);
}

function systemBrowsers(): string[] {
  return [
    process.env.PLAYWRIGHT_BROWSER_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter((v): v is string => Boolean(v && v.trim()));
}

function profileDirFor(platform: Platform) {
  return path.join(process.cwd(), ".local", "browser-profiles", platform);
}

async function launch(platform: Platform): Promise<BrowserContext> {
  const profileDir = profileDirFor(platform);
  await fs.mkdir(profileDir, { recursive: true });
  const base = {
    headless: false,
    viewport: { width: 1280, height: 860 },
    args: ["--disable-blink-features=AutomationControlled"],
  };
  try {
    return await chromium.launchPersistentContext(profileDir, base);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/Executable doesn't exist|playwright install/i.test(message)) throw err;
    for (const executablePath of systemBrowsers()) {
      if (!existsSync(executablePath)) continue;
      console.log(`[agent] Bundled Playwright Chromium missing; using system browser: ${executablePath}`);
      return await chromium.launchPersistentContext(profileDir, { ...base, executablePath });
    }
    throw err;
  }
}

function getPrisma() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}

function getS3() {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || (process.env.NEON_S3_ENDPOINT_HOST ? `https://${process.env.NEON_S3_ENDPOINT_HOST}` : undefined);
  const region = process.env.AWS_REGION || "auto";
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const bucket = process.env.AWS_S3_BUCKET || process.env.AWS_BUCKET_NAME;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { bucket, client: new S3Client({ region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } }) };
}

async function downloadMediaToTemp(media: { id: string; url: string; mimeType: string; kind: string }[]) {
  const s3 = getS3();
  if (!s3) throw new Error("Object storage is not configured; cannot attach media safely.");
  const dir = path.join(os.tmpdir(), "social-studio-publish");
  mkdirSync(dir, { recursive: true });
  const out: string[] = [];
  for (const m of media) {
    // url is like /api/media/<id>; storage key is in DB as mediaFiles.url in schema? actually schema stores "s3://key" in url? Wait no.
    // In our codebase mediaFiles.url stores s3://<key>. Confirmed by storage.ts.
    const key = m.url.startsWith("s3://") ? m.url.replace(/^s3:\/\//, "") : m.url;
    const res = await s3.client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error(`Could not download media ${m.id}.`);
    const ext = m.mimeType === "image/jpeg" ? ".jpg" : m.mimeType === "image/png" ? ".png" : m.mimeType === "image/webp" ? ".webp" : m.mimeType === "image/gif" ? ".gif" : m.mimeType === "video/mp4" ? ".mp4" : m.mimeType === "video/webm" ? ".webm" : m.mimeType === "video/quicktime" ? ".mov" : "";
    const file = path.join(dir, `${m.id}${ext}`);
    writeFileSync(file, Buffer.from(bytes));
    out.push(file);
  }
  return out;
}

async function logJob(prisma: PrismaClient, jobId: string, level: "info" | "warn" | "error", message: string, metadata?: unknown) {
  await prisma.publishingLog.create({ data: { jobId, level, message, metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined } }).catch(() => {});
  const prefix = level === "error" ? "ERROR" : level === "warn" ? "WARN" : "INFO";
  console.log(`[agent][${prefix}] ${message}`);
}

async function runPublish(jobId: string) {
  const prisma = getPrisma();
  const job = await prisma.publishingJob.findUnique({
    where: { id: jobId },
    include: {
      post: { include: { mediaFiles: { orderBy: { createdAt: "asc" } } } },
      socialAccount: true,
    },
  });
  if (!job) throw new Error(`Publishing job not found: ${jobId}`);
  const platform = job.socialAccount.platform as Platform;
  if (platform !== "facebook") {
    await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "failed", errorMessage: "Only Facebook publishing is implemented in Phase 2.", completedAt: new Date() } });
    await logJob(prisma, job.id, "error", "Only Facebook publishing is implemented in Phase 2.");
    return;
  }

  // lock/conflict guard
  const lockPath = path.join(profileDirFor(platform), "SingletonLock");
  if (existsSync(lockPath)) {
    await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "failed", errorMessage: "Browser profile is locked by another running browser session. Close it and retry." , completedAt: new Date()} });
    await prisma.post.update({ where: { id: job.postId }, data: { status: "failed" } }).catch(() => {});
    await logJob(prisma, job.id, "error", "Browser profile is locked (SingletonLock present). Refusing to launch a second context.");
    return;
  }

  await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "publishing", startedAt: new Date(), attempts: { increment: 1 }, errorMessage: null } });
  await prisma.post.update({ where: { id: job.postId }, data: { status: "publishing" } });
  await logJob(prisma, job.id, "info", "Publishing agent started. Opening verified Facebook browser profile.", { platform, postId: job.postId });

  let context: BrowserContext | null = null;
  try {
    context = await launch(platform);
    const page = context.pages()[0] ?? await context.newPage();
    await logJob(prisma, job.id, "info", "Checking Facebook session before publishing.");
    await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2000);
    const url = page.url();
    const cookies = await context.cookies(["https://www.facebook.com", "https://facebook.com"]);
    const hasCUser = cookies.some((c) => c.name === "c_user" && c.value);
    const hasXs = cookies.some((c) => c.name === "xs" && c.value);
    const onLogin = /facebook\.com\/(login|recover|cookie)/i.test(url);
    const onCheckpoint = /facebook\.com\/(checkpoint|two_step_verification|login\/device-based)/i.test(url);
    if (onCheckpoint) {
      await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "action_required", errorMessage: `Facebook security checkpoint detected (${url}).` } });
      await prisma.post.update({ where: { id: job.postId }, data: { status: "action_required" } });
      await logJob(prisma, job.id, "warn", "Facebook security checkpoint detected. Manual action required; no content published.", { url });
      return;
    }
    if (onLogin || !(hasCUser && hasXs)) {
      await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "failed", errorMessage: `Facebook session not verified (url: ${url}).`, completedAt: new Date() } });
      await prisma.post.update({ where: { id: job.postId }, data: { status: "failed" } });
      await logJob(prisma, job.id, "error", "Facebook session not verified. Reconnect/verify before publishing.", { url, hasCUser, hasXs });
      return;
    }

    // Open composer
    const composerSelectors = [
      '[role="button"][aria-label*="What\'s on your mind" i]',
      '[role="button"][aria-label*="Create a post" i]',
      '[aria-label="Create a post"]',
      'div[role="button"] span:has-text("What\'s on your mind")',
    ];
    let opened = false;
    for (const sel of composerSelectors) {
      const loc = page.locator(sel).first();
      if (await loc.count().catch(() => 0)) { await loc.click({ timeout: 5000 }).catch(() => {}); opened = true; break; }
    }
    if (!opened) {
      await page.goto("https://www.facebook.com/me", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(1500);
      for (const sel of composerSelectors) {
        const loc = page.locator(sel).first();
        if (await loc.count().catch(() => 0)) { await loc.click({ timeout: 5000 }).catch(() => {}); opened = true; break; }
      }
    }
    if (!opened) {
      await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "action_required", errorMessage: "Could not safely locate Facebook composer. Manual publishing required." } });
      await prisma.post.update({ where: { id: job.postId }, data: { status: "action_required" } });
      await logJob(prisma, job.id, "warn", "Could not safely locate Facebook composer. No content was published.", { url: page.url() });
      return;
    }
    await page.waitForTimeout(1500);

    const text = [job.post.title ? `${job.post.title}\n\n` : "", job.post.content].join("").trim();
    const editor = page.locator('[role="textbox"][contenteditable="true"], div[contenteditable="true"][role="textbox"]').first();
    if (await editor.count().catch(() => 0)) {
      await editor.click({ timeout: 5000 }).catch(() => {});
      await page.keyboard.insertText(text).catch(() => {});
      await logJob(prisma, job.id, "info", "Inserted post text into Facebook composer. NOT published.");
    } else {
      await logJob(prisma, job.id, "warn", "Composer opened but text editor not confidently detected; manual paste may be required.");
    }

    // Media attach (safe best-effort): download to temp files and set on file chooser if available.
    if (job.post.mediaFiles.length > 0) {
      try {
        const files = await downloadMediaToTemp(job.post.mediaFiles.map((m) => ({ id: m.id, url: m.url, mimeType: m.mimeType, kind: m.kind })));
        const photoBtn = page.locator('[aria-label="Photo/video"], [aria-label="Photo/Video"], [aria-label*="Photo"]').first();
        if (await photoBtn.count().catch(() => 0)) {
          const chooserPromise = page.waitForEvent("filechooser", { timeout: 5000 });
          await photoBtn.click({ timeout: 5000 }).catch(() => {});
          const chooser = await chooserPromise.catch(() => null);
          if (chooser) {
            await chooser.setFiles(files);
            await logJob(prisma, job.id, "info", `Attached ${files.length} media file(s) to composer. NOT published.`);
          } else {
            await logJob(prisma, job.id, "warn", "Could not capture file chooser; media files were downloaded locally but not attached automatically.");
          }
        } else {
          await logJob(prisma, job.id, "warn", "Photo/video control not found; media not attached automatically.");
        }
      } catch (e) {
        await logJob(prisma, job.id, "warn", `Media attach skipped: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    // IMPORTANT SAFETY: do NOT click final Publish/Post button.
    await prisma.publishingJob.update({
      where: { id: job.id },
      data: {
        status: "action_required",
        errorMessage: "Composer prepared. Explicit owner confirmation is required in the browser; Social Studio did not click Publish.",
        completedAt: null,
      },
    });
    await prisma.post.update({ where: { id: job.postId }, data: { status: "action_required" } });
    await logJob(prisma, job.id, "warn", "STOPPED before publishing. Review the prepared Facebook composer and click Post manually ONLY if you approve. Then mark result manually if needed.");
    console.log("[agent] Publishing prepared and paused for explicit manual confirmation. No content was published.");
    // keep browser open for manual confirmation
    await new Promise<void>((resolve) => context!.on("close", () => resolve()));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "failed", errorMessage: message, completedAt: new Date() } }).catch(() => {});
    await prisma.post.update({ where: { id: job.postId }, data: { status: "failed" } }).catch(() => {});
    await logJob(prisma, job.id, "error", `Publishing failed: ${message}`);
    throw err;
  } finally {
    try { await context?.close(); } catch { /* may already be closed */ }
    await prisma.$disconnect().catch(() => {});
  }
}

async function runConnect(platform: Platform) {
  const config = CONFIG[platform];
  const pdir = profileDirFor(platform);
  await fs.mkdir(pdir, { recursive: true });
  console.log(`[agent] Platform: ${config.label}`);
  console.log(`[agent] Profile: ${pdir}`);
  console.log(`[agent] Opening official site for manual login. No passwords are stored by Social Studio.`);
  console.log(`[agent] After you finish logging in, close the browser window. Then click Verify in Social Studio.`);
  const context = await launch(platform);
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(config.loginUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => { if (!settled) { settled = true; resolve(); } };
    context.on("close", done);
    page.on("close", async () => {
      if (context.pages().length === 0) { try { await context.close(); } catch { /* ignore */ } done(); }
    });
  });
  console.log(`[agent] Browser closed for ${config.label}. Return to Social Studio and click Verify connection.`);
}

async function main() {
  const [command, arg] = process.argv.slice(2);
  if (!command || !arg) usage();
  if (command === "publish") {
    await runPublish(arg);
    return;
  }
  if (!(arg in CONFIG)) usage();
  const platform = arg as Platform;
  if (!["connect", "open"].includes(command)) usage();
  await runConnect(platform);
}

main().catch((err) => {
  console.error("[agent] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
