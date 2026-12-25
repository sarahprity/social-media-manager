import "dotenv/config";
import { chromium, type BrowserContext } from "playwright";
import fs from "node:fs/promises";
import { existsSync, mkdirSync, writeFileSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient, type Prisma } from "../prisma/generated/client";
import { getPublishAdapter } from "./publish-adapters";
import { parseMetricsFromText, hasAnyMetric, computeEngagementRate } from "../src/modules/analytics/lib/parse";
import { notificationEnabled } from "../src/modules/settings/lib/preferences";

type Platform = "facebook" | "x" | "tiktok" | "instagram" | "linkedin" | "youtube";
const AGENT_VERSION = "2026-05-publish-diag-1";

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
  console.log("       npm run agent -- publish-next");
  console.log("       npm run agent -- worker [--once]");
  console.log("       npm run agent -- analytics [--user <id>] [--platform <platform>]");
  console.log("       npm run agent -- analytics-worker [--interval-minutes 30]");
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

function getBrowserProfilesDir(): string {
  const envDir = process.env.BROWSER_PROFILES_DIR;
  if (envDir && envDir.trim()) return envDir.trim();
  return path.join(os.homedir(), ".social-studio", "browser-profiles");
}

function profileDirFor(platform: Platform) {
  return path.join(getBrowserProfilesDir(), platform);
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

function env(...names: string[]): string | undefined {
  for (const name of names) {
    const v = process.env[name]?.trim();
    if (v) return v;
  }
  return undefined;
}

function getS3() {
  const endpoint = env("S3_ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL") || (env("NEON_S3_ENDPOINT_HOST") ? `https://${env("NEON_S3_ENDPOINT_HOST")}` : undefined);
  const region = env("S3_REGION", "AWS_REGION") || "auto";
  const accessKeyId = env("S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID");
  const secretAccessKey = env("S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY");
  const bucket = env("S3_BUCKET", "NEON_S3_BUCKET", "AWS_S3_BUCKET", "BUCKET_NAME", "AWS_BUCKET_NAME") ?? (env("AWS_ENDPOINT_URL_S3", "S3_ENDPOINT") ? "uploads" : undefined);
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) return { client: null as null, missing: [
    ...(!endpoint ? ["S3_ENDPOINT/AWS_ENDPOINT_URL_S3"] : []),
    ...(!accessKeyId ? ["S3_ACCESS_KEY_ID/AWS_ACCESS_KEY_ID"] : []),
    ...(!secretAccessKey ? ["S3_SECRET_ACCESS_KEY/AWS_SECRET_ACCESS_KEY"] : []),
    ...(!bucket ? ["S3_BUCKET/AWS_S3_BUCKET"] : []),
  ] };
  return { bucket, client: new S3Client({ region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } }), missing: [] as string[] };
}

async function downloadMediaToTempDetailed(media: { id: string; url: string; mimeType: string; kind: string }[], log: (level: "info" | "warn" | "error", message: string, metadata?: unknown) => Promise<void>) {
  const s3 = getS3();
  if (!s3.client) throw new Error(`Object storage is not configured; cannot attach media safely. Missing: ${s3.missing.join(", ")}`);
  const dir = path.join(os.tmpdir(), "social-studio-publish");
  mkdirSync(dir, { recursive: true });
  const out: Array<{ path: string; bytes: number; mimeType: string; kind: string; id: string }> = [];
  for (const m of media) {
    const key = m.url.startsWith("s3://") ? m.url.replace(/^s3:\/\//, "") : m.url;
    await log("info", "Downloading media from object storage.", { id: m.id, kind: m.kind, mimeType: m.mimeType, keyPrefix: key.slice(0, 12) + "..." });
    const res = await s3.client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error(`Could not download media ${m.id} (empty body).`);
    const ext = m.mimeType === "image/jpeg" ? ".jpg" : m.mimeType === "image/png" ? ".png" : m.mimeType === "image/webp" ? ".webp" : m.mimeType === "image/gif" ? ".gif" : m.mimeType === "video/mp4" ? ".mp4" : m.mimeType === "video/webm" ? ".webm" : m.mimeType === "video/quicktime" ? ".mov" : "";
    const file = path.join(dir, `${m.id}${ext}`);
    writeFileSync(file, Buffer.from(bytes));
    const size = fsSyncStatSize(file);
    if (size <= 0) throw new Error(`Downloaded media file is empty: ${m.id}`);
    await log("info", "Media downloaded to temp file.", { id: m.id, bytes: size, mimeType: m.mimeType, ext, pathBasename: path.basename(file) });
    out.push({ path: file, bytes: size, mimeType: m.mimeType, kind: m.kind, id: m.id });
  }
  return out;
}

function fsSyncStatSize(file: string): number {
  try { return statSync(file).size; } catch { return -1; }
}

async function logJob(prisma: PrismaClient, jobId: string, level: "info" | "warn" | "error", message: string, metadata?: unknown) {
  await prisma.publishingLog.create({ data: { jobId, level, message, metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined } }).catch(() => {});
  const prefix = level === "error" ? "ERROR" : level === "warn" ? "WARN" : "INFO";
  console.log(`[agent][${prefix}] ${message}${metadata ? ` ${JSON.stringify(metadata)}` : ""}`);
}

async function createAgentNotification(prisma: PrismaClient, input: { userId: string; type: string; title: string; message: string; href: string; metadata: Prisma.InputJsonValue }) {
  const settings = await prisma.userSettings.findUnique({ where: { userId: input.userId } }).catch(() => null);
  if (settings && !notificationEnabled(settings, input.type)) return;
  await prisma.notification.create({ data: { userId: input.userId, type: input.type, title: input.title, message: input.message, href: input.href, metadata: input.metadata } }).catch(() => {});
}

async function refreshPostStatus(prisma: PrismaClient, postId: string) {
  const jobs = await prisma.publishingJob.findMany({ where: { postId }, select: { status: true } });
  if (jobs.length === 0) return;
  const statuses = jobs.map((j) => j.status);
  const next =
    statuses.some((s) => s === "publishing") ? "publishing" :
    statuses.some((s) => s === "pending" || s === "scheduled") ? "pending" :
    statuses.some((s) => s === "action_required") ? "action_required" :
    statuses.every((s) => s === "published") ? "published" :
    statuses.some((s) => s === "failed") ? "failed" : "draft";
  await prisma.post.update({ where: { id: postId }, data: { status: next } }).catch(() => {});
}

async function markJob(prisma: PrismaClient, jobId: string, postId: string, status: "pending" | "scheduled" | "publishing" | "action_required" | "published" | "failed", errorMessage?: string | null, extra?: { publishUrl?: string | null; externalPostId?: string | null; completed?: boolean }) {
  const previous = await prisma.publishingJob.findUnique({ where: { id: jobId }, include: { post: { select: { authorId: true, title: true } }, socialAccount: { select: { platform: true } } } });
  await prisma.publishingJob.update({
    where: { id: jobId },
    data: {
      status,
      errorMessage: errorMessage ?? null,
      publishUrl: extra?.publishUrl ?? undefined,
      externalPostId: extra?.externalPostId ?? undefined,
      completedAt: extra?.completed ? new Date() : (status === "failed" || status === "published" ? new Date() : undefined),
    },
  });
  await refreshPostStatus(prisma, postId);
  if (previous && previous.status !== status && ["published", "failed", "action_required"].includes(status)) {
    const platformLabel = CONFIG[previous.socialAccount.platform as Platform]?.label || previous.socialAccount.platform;
    const title = status === "published" ? "Post published" : status === "failed" ? "Publishing failed" : "Manual action required";
    const message = `${platformLabel}: ${previous.post.title?.trim() || "Untitled post"} - ${errorMessage || status.replace("_", " ")}`;
    await createAgentNotification(prisma, { userId: previous.post.authorId, type: status, title, message, href: "/#publishing", metadata: { postId, jobId, platform: previous.socialAccount.platform } as Prisma.InputJsonValue });
  }
}

async function runPublish(jobId: string) {
  const prisma = getPrisma();
  const job = await prisma.publishingJob.findUnique({
    where: { id: jobId },
    include: { post: { include: { mediaFiles: { orderBy: { createdAt: "asc" } } } }, socialAccount: true },
  });
  if (!job) throw new Error(`Publishing job not found: ${jobId}`);
  const platform = job.socialAccount.platform as Platform;
  await logJob(prisma, job.id, "info", `Agent version ${AGENT_VERSION} starting publish.`, { platform, jobStatus: job.status });

  const adapter = getPublishAdapter(platform);
  if (!adapter) {
    await markJob(prisma, job.id, job.postId, "failed", "No browser publishing adapter is implemented for this platform yet.", { completed: true });
    await logJob(prisma, job.id, "error", `No browser publishing adapter implemented for ${platform}.`);
    return;
  }

  // Duplicate-safety guard: do not republish already published/completed jobs.
  if (job.status === "published" && job.publishUrl) {
    await logJob(prisma, job.id, "warn", "Job is already published with a confirmed URL; skipping duplicate publish.", { publishUrl: job.publishUrl });
    return;
  }

  const lockPath = path.join(profileDirFor(platform), "SingletonLock");
  if (existsSync(lockPath)) {
    await markJob(prisma, job.id, job.postId, "failed", "Browser profile is locked by another running browser session. Close it and retry.", { completed: true });
    await logJob(prisma, job.id, "error", "Browser profile is locked (SingletonLock present). Refusing to launch a second context.");
    return;
  }

  await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "publishing", startedAt: new Date(), attempts: { increment: 1 }, errorMessage: null } });
  await refreshPostStatus(prisma, job.postId);
  await logJob(prisma, job.id, "info", `Publishing agent started for ${platform}. Opening verified browser profile.`, { platform, postId: job.postId, mode: adapter.mode });

  // Safe diagnostics: no caption text, no secrets, no full URLs.
  const mediaSummary = job.post.mediaFiles.map((m) => ({ id: m.id, kind: m.kind, mimeType: m.mimeType, hasUrl: !!m.url, urlScheme: m.url.startsWith("s3://") ? "s3" : m.url.startsWith("http") ? "http" : "other" }));
  await logJob(prisma, job.id, "info", "Loaded job payload.", {
    postId: job.postId,
    titlePresent: !!job.post.title,
    titleLength: (job.post.title || "").length,
    contentLength: (job.post.content || "").length,
    contentHasHashtag: /#\w+/.test(job.post.content || ""),
    targetPlatforms: job.post.targetPlatforms,
    mediaCount: job.post.mediaFiles.length,
    media: mediaSummary,
  });

  let context: BrowserContext | null = null;
  const tempFiles: string[] = [];
  try {
    let localMediaFiles: string[] = [];
    if (job.post.mediaFiles.length > 0) {
      const detailed = await downloadMediaToTempDetailed(job.post.mediaFiles.map((m) => ({ id: m.id, url: m.url, mimeType: m.mimeType, kind: m.kind })), (level, message, metadata) => logJob(prisma, job.id, level, message, metadata));
      localMediaFiles = detailed.map((d) => d.path);
      tempFiles.push(...localMediaFiles);
      const missing = localMediaFiles.filter((f) => !existsSync(f) || fsSyncStatSize(f) <= 0);
      if (missing.length > 0) {
        throw new Error(`Downloaded media missing/empty before attach: ${missing.map((m) => path.basename(m)).join(", ")}`);
      }
      await logJob(prisma, job.id, "info", `Prepared ${detailed.length} temp media file(s) for upload.`, { files: detailed.map((d) => ({ id: d.id, bytes: d.bytes, mimeType: d.mimeType, kind: d.kind, ext: path.extname(d.path) })) });
    } else {
      await logJob(prisma, job.id, "info", "No media files attached to post.");
    }

    context = await launch(platform);
    const page = context.pages()[0] ?? await context.newPage();
    await logJob(prisma, job.id, "info", "Browser context launched.", { pageUrl: page.url() });
    const result = await adapter.publish({
      page,
      target: {
        platform,
        jobId: job.id,
        postId: job.postId,
        content: job.post.content,
        title: job.post.title,
        mediaFiles: localMediaFiles,
      },
      log: (level, message, metadata) => logJob(prisma, job.id, level, message, metadata),
    });

    if (result.status === "published") {
      if (!result.publishUrl) {
        // Safety: never mark published without verification evidence.
        await markJob(prisma, job.id, job.postId, "action_required", "Adapter reported published but no publish URL/confirmation evidence was provided. Manual verification required; not marked published.");
        await logJob(prisma, job.id, "warn", "Blocked published status because no publish confirmation URL was provided.");
      } else {
        await markJob(prisma, job.id, job.postId, "published", null, { publishUrl: result.publishUrl, externalPostId: result.externalPostId ?? null, completed: true });
        await logJob(prisma, job.id, "info", `Publish confirmed. ${result.message}`, { publishUrl: result.publishUrl });
      }
    } else if (result.status === "action_required") {
      await markJob(prisma, job.id, job.postId, "action_required", result.message, { publishUrl: result.publishUrl ?? null, completed: false });
      await logJob(prisma, job.id, "warn", result.message);
      console.log("[agent] Publishing paused for manual confirmation/action. No content was auto-published.");
      await new Promise<void>((resolve) => context!.on("close", () => resolve()));
    } else {
      await markJob(prisma, job.id, job.postId, "failed", result.message, { completed: true });
      await logJob(prisma, job.id, "error", result.message);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await markJob(prisma, job.id, job.postId, "failed", message, { completed: true }).catch(() => {});
    await logJob(prisma, job.id, "error", `Publishing failed: ${message}`);
    throw err;
  } finally {
    for (const f of tempFiles) {
      try { if (existsSync(f)) unlinkSync(f); } catch { /* ignore cleanup errors */ }
    }
    if (tempFiles.length > 0) console.log(`[agent][INFO] Cleaned up ${tempFiles.length} temp media file(s).`);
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

async function runPublishNext() {
  const prisma = getPrisma();
  try {
        const now = new Date();
    const dueScheduled = await prisma.publishingJob.findFirst({
      where: { status: "scheduled", scheduledFor: { lte: now } },
      orderBy: { scheduledFor: "asc" },
      select: { id: true, postId: true, scheduledFor: true, post: { select: { authorId: true, title: true } }, socialAccount: { select: { platform: true } } },
    });
    if (dueScheduled?.scheduledFor) {
      const ageMs = now.getTime() - dueScheduled.scheduledFor.getTime();
      if (ageMs > 10 * 60 * 1000) {
        await prisma.publishingJob.update({ where: { id: dueScheduled.id }, data: { status: "failed", errorMessage: "Missed schedule: local agent was offline/unavailable at scheduled time. Not auto-published to avoid duplicates; reschedule or retry explicitly.", completedAt: now } });
        await prisma.publishingLog.create({ data: { jobId: dueScheduled.id, level: "warn", message: "Missed scheduled execution window while agent was offline/unavailable. Marked failed without publishing." } }).catch(() => {});
        await refreshPostStatus(prisma, dueScheduled.postId);
        await createAgentNotification(prisma, { userId: dueScheduled.post.authorId, type: "schedule_missed", title: "Scheduled post missed", message: `${CONFIG[dueScheduled.socialAccount.platform as Platform]?.label || dueScheduled.socialAccount.platform}: ${dueScheduled.post.title?.trim() || "Untitled post"} - local agent was unavailable; not auto-published.`, href: "/#scheduler", metadata: { postId: dueScheduled.postId, jobId: dueScheduled.id, platform: dueScheduled.socialAccount.platform } as Prisma.InputJsonValue });
        console.log(`[agent] Marked missed scheduled job ${dueScheduled.id} (no publish attempted).`);
        return;
      }
      await prisma.publishingJob.update({ where: { id: dueScheduled.id }, data: { status: "pending", errorMessage: null } });
      await prisma.publishingLog.create({ data: { jobId: dueScheduled.id, level: "info", message: "Scheduled time reached; claimed by local agent worker for publishing." } }).catch(() => {});
      console.log(`[agent] Claimed due scheduled job ${dueScheduled.id}`);
      await runPublish(dueScheduled.id);
      return;
    }

    const job = await prisma.publishingJob.findFirst({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!job) {
      console.log("[agent] No pending/due publishing jobs.");
      return;
    }
    console.log(`[agent] Claimed pending job ${job.id}`);
    await runPublish(job.id);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function collectMetricsFromPage(page: import("playwright").Page) {
  const text = await page.evaluate(() => {
    const parts: string[] = [];
    const push = (v: string | null | undefined) => { if (v) parts.push(v); };
    push(document.body?.innerText || "");
    document.querySelectorAll("[aria-label]").forEach((el) => push(el.getAttribute("aria-label")));
    document.querySelectorAll("meta[property],meta[name]").forEach((el) => { push(el.getAttribute("content")); });
    return parts.join("\n").slice(0, 200000);
  }).catch(() => "");
  return parseMetricsFromText(text || "");
}

async function runAnalytics(opts: { userId?: string; platform?: Platform; once?: boolean }) {
  const prisma = getPrisma();
  try {
    const user = opts.userId ? await prisma.user.findUnique({ where: { id: opts.userId } }) : await prisma.user.findFirst();
    if (!user) throw new Error("No user found for analytics collection.");
    const platforms: Platform[] = opts.platform ? [opts.platform] : ["facebook","x","instagram","linkedin","tiktok","youtube"];
    for (const platform of platforms) {
      const account = await prisma.socialAccount.findFirst({ where: { userId: user.id, platform, status: "connected" } });
      if (!account) {
        await prisma.analyticsSnapshot.create({ data: { userId: user.id, platform, status: "unavailable", source: "browser_agent", message: "Account not connected/verified; metrics unavailable." } });
        await logJobSafe(prisma, null, "warn", `Analytics skipped for ${platform}: account not connected.`);
        continue;
      }
      const jobs = await prisma.publishingJob.findMany({
        where: { post: { authorId: user.id }, socialAccountId: account.id, status: "published", publishUrl: { not: null } },
        orderBy: { completedAt: "desc" },
        take: 10,
        include: { post: { select: { id: true, title: true } } },
      });
      if (jobs.length === 0) {
        await prisma.analyticsSnapshot.create({ data: { userId: user.id, socialAccountId: account.id, platform, status: "unavailable", source: "browser_agent", message: "No published post URL found for this connected account; no fake metrics generated." } });
        continue;
      }

      const lockPath = path.join(profileDirFor(platform), "SingletonLock");
      if (existsSync(lockPath)) {
        await prisma.analyticsSnapshot.create({ data: { userId: user.id, socialAccountId: account.id, platform, status: "unavailable", source: "browser_agent", message: "Browser profile is locked; close agent browser and refresh analytics." } });
        continue;
      }

      let context: BrowserContext | null = null;
      try {
        context = await launch(platform);
        const page = context.pages()[0] ?? await context.newPage();
        for (const job of jobs) {
          const url = job.publishUrl!;
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
          await page.waitForTimeout(2000);
          const metrics = await collectMetricsFromPage(page);
          const hasAny = hasAnyMetric(metrics);
          const engagementRate = computeEngagementRate(metrics);
          await prisma.analyticsSnapshot.create({
            data: {
              userId: user.id,
              socialAccountId: account.id,
              postId: job.postId,
              publishingJobId: job.id,
              platform,
              likes: metrics.likes,
              comments: metrics.comments,
              shares: metrics.shares,
              views: metrics.views,
              engagementRate,
              status: hasAny ? "collected" : "unavailable",
              source: "browser_agent",
              message: hasAny ? "Metrics collected from accessible published post page." : "Published page opened, but metrics were not accessible/visible; marked unavailable (not zero).",
              metadata: { publishUrlHost: (() => { try { return new URL(url).host; } catch { return null; } })(), collectedFields: Object.entries(metrics).filter(([,v]) => v !== null).map(([k]) => k) },
            },
          });
          console.log(`[agent][analytics] ${platform} job=${job.id} collected=${hasAny}`);
        }
      } catch (e) {
        await prisma.analyticsSnapshot.create({ data: { userId: user.id, socialAccountId: account.id, platform, status: "failed", source: "browser_agent", message: e instanceof Error ? e.message : String(e) } });
      } finally {
        try { await context?.close(); } catch {}
      }
    }
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function logJobSafe(prisma: PrismaClient, jobId: string | null, level: "info"|"warn"|"error", message: string) {
  console.log(`[agent][${level.toUpperCase()}] ${message}`);
  if (!jobId) return;
  await prisma.publishingLog.create({ data: { jobId, level, message } }).catch(() => {});
}

async function runAnalyticsWorker(intervalMinutes: number) {
  const minutes = Number.isFinite(intervalMinutes) && intervalMinutes > 0 ? intervalMinutes : 30;
  console.log(`[agent] Analytics worker started (interval ${minutes}m).`);
  while (true) {
    try { await runAnalytics({ once: true }); } catch (e) { console.error("[agent][analytics] cycle failed:", e instanceof Error ? e.message : e); }
    await new Promise((r) => setTimeout(r, minutes * 60 * 1000));
  }
}

async function runWorker(once: boolean) {
  do {
    await runPublishNext();
    if (once) break;
    await new Promise((r) => setTimeout(r, 5000));
  } while (true);
}

async function main() {
  const [command, arg, flag] = process.argv.slice(2);
  if (!command) usage();
  if (command === "publish-next") { await runPublishNext(); return; }
  if (command === "worker") { await runWorker(flag === "--once" || arg === "--once"); return; }
  if (command === "analytics") {
    const args = process.argv.slice(3);
    const get = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i+1] : undefined; };
    const platform = get("--platform") as Platform | undefined;
    const userId = get("--user");
    await runAnalytics({ platform: platform && (platform in CONFIG) ? platform : undefined, userId });
    return;
  }
  if (command === "analytics-worker") {
    const args = process.argv.slice(3);
    const get = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i+1] : undefined; };
    const mins = Number(get("--interval-minutes") || "30");
    await runAnalyticsWorker(mins);
    return;
  }
  if (!arg) usage();
  if (command === "publish") { await runPublish(arg); return; }
  if (!(arg in CONFIG)) usage();
  const platform = arg as Platform;
  if (!["connect", "open"].includes(command)) usage();
  await runConnect(platform);
}

main().catch((err) => {
  console.error("[agent] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});

