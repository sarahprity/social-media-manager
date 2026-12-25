import "server-only";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { getPlatformLabel, type Platform } from "@/src/modules/social-accounts";
import type { Prisma, PublishingJobStatus } from "@/prisma/generated/client";
import { checkLocalPublishingAgent } from "./agent-check";
import { createNotification } from "@/src/modules/notifications/server";
import { getEffectiveSettings } from "@/src/modules/settings/server";

import { parseDateTimeLocalAsTimeZone, formatInTimeZone } from "@/src/shared/lib/timezone";
import { createHash } from "node:crypto";

const PUBLISHABLE: Platform[] = ["facebook"]; // Browser-agent adapters implemented

export type PublishActionState = { ok: boolean; message: string; jobId?: string };
export type PublishBatchResult = {
  ok: boolean;
  message: string;
  results: Array<{ platform: Platform; ok: boolean; message: string; jobId?: string; mode: "manual" | "automatic" | "unsupported" }>;
};

function getBrowserProfilesDir(): string {
  const envDir = process.env.BROWSER_PROFILES_DIR;
  if (envDir && envDir.trim()) return envDir.trim();
  return path.join(os.homedir(), ".social-studio", "browser-profiles");
}

function profileLockPath(platform: Platform) {
  return path.join(getBrowserProfilesDir(), platform, "SingletonLock");
}
function isProfileLocked(platform: Platform) { try { return fs.existsSync(profileLockPath(platform)); } catch { return false; } }
function makeDedupeKey(postId: string, platform: Platform, content: string, mediaIds: string[]) {
  const h = createHash("sha256").update(JSON.stringify({ postId, platform, content, mediaIds: [...mediaIds].sort() })).digest("hex");
  return `${platform}:${postId}:${h}`;
}

async function assertPostOwnedByCurrentUser(postId: string) {
  const user = await getCurrentUser();
  const post = await prisma.post.findFirst({
    where: { id: postId, authorId: user.id },
    include: { mediaFiles: { orderBy: { createdAt: "asc" } } },
  });
  if (!post) throw new Error("Post not found.");
  return { user, post };
}

function makeAgentLogPath(platform: Platform) {
  const logsDir = path.join(process.cwd(), ".local", "agent-logs");
  fs.mkdirSync(logsDir, { recursive: true });
  return path.join(logsDir, `${platform}-publish.log`);
}

function canStartLocalAgent(): boolean {
  if (process.env.VERCEL) return false;
  if (process.env.DISABLE_LOCAL_AGENT_AUTOSTART === "1") return false;
  return true;
}

export function startPublishAgent(jobId: string, platform: Platform): { ok: boolean; message: string } {
  if (!canStartLocalAgent()) {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued for local agent pickup.` };
  }

  const preflight = checkLocalPublishingAgent();
  if (!preflight.ok) {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued; local agent is not available to auto-start (${preflight.message}).` };
  }

  const projectRoot = process.cwd();
  const logPath = makeAgentLogPath(platform);
  let out: number;
  let err: number;
  try {
    out = fs.openSync(logPath, "a");
    err = fs.openSync(logPath, "a");
  } catch {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued; could not open local agent log.` };
  }

  try {
    const isWin = process.platform === "win32";
    const cmd = isWin ? (process.env.ComSpec || "cmd.exe") : "npm";
    const args = isWin
      ? ["/d", "/s", "/c", "npm", "run", "agent", "--", "publish", jobId]
      : ["run", "agent", "--", "publish", jobId];
    const child = spawn(cmd, args, {
      cwd: projectRoot,
      detached: true,
      stdio: ["ignore", out, err],
      env: { ...process.env },
      windowsHide: false,
    });
    child.on("error", () => { /* surfaced by logs/job state */ });
    child.unref();
    return { ok: true, message: `${getPlatformLabel(platform)}: queued for local agent pickup.` };
  } catch {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued for local agent pickup.` };
  } finally {
    try { fs.closeSync(out); } catch { /* ignore */ }
    try { fs.closeSync(err); } catch { /* ignore */ }
  }
}

function startAgentForJob(jobId: string, platform: Platform, autoStartAgent: boolean): { ok: boolean; message: string } {
  if (!canStartLocalAgent()) {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued for local agent pickup.` };
  }
  if (!autoStartAgent) {
    return { ok: true, message: `${getPlatformLabel(platform)}: queued; automatic agent start is disabled in Settings. Run the local worker manually.` };
  }
  return startPublishAgent(jobId, platform);
}

async function createOrReuseJobForPlatform(input: {
  userId: string;
  post: { id: string; content: string; targetPlatforms: Platform[]; mediaFiles: { id: string }[]; status: string };
  platform: Platform;
  scheduledFor?: Date | null;
  autoStartAgent: boolean;
  timeZone: string;
}): Promise<PublishActionState & { mode: "manual" | "automatic" | "unsupported" }> {
  const { userId, post, platform, scheduledFor, autoStartAgent, timeZone } = input;
  if (!PUBLISHABLE.includes(platform)) {
    return { ok: false, mode: "unsupported", message: `${getPlatformLabel(platform)}: no local browser publishing adapter is implemented yet (manual/unsupported).` };
  }
  if (post.targetPlatforms.length > 0 && !post.targetPlatforms.includes(platform)) {
    return { ok: false, mode: "unsupported", message: `${getPlatformLabel(platform)}: not selected on this post.` };
  }
  const account = await prisma.socialAccount.findFirst({ where: { userId, platform, status: "connected" } });
  if (!account) {
    return { ok: false, mode: "manual", message: `${getPlatformLabel(platform)}: not connected/verified. Connect and verify first.` };
  }

  // For immediate local publishing, avoid double-launch if a local browser profile is already in use.
  if (!scheduledFor && canStartLocalAgent() && isProfileLocked(platform)) {
    return { ok: false, mode: "manual", message: `${getPlatformLabel(platform)}: browser profile is in use. Close the agent browser for this platform, then retry.` };
  }

  const mediaIds = post.mediaFiles.map((m) => m.id);
  const dedupeKey = makeDedupeKey(post.id, platform, post.content, mediaIds);
const existing = await prisma.publishingJob.findUnique({ where: { dedupeKey } });
  const desiredStatus = scheduledFor ? "scheduled" : "pending";

  if (existing) {
    if (existing.attempts >= existing.maxAttempts) {
      return { ok: false, mode: "manual", jobId: existing.id, message: `${getPlatformLabel(platform)}: maximum publish attempts (${existing.maxAttempts}) reached; no further retries.` };
    }
    if (existing.status === "published") {
      return { ok: false, mode: "manual", jobId: existing.id, message: `${getPlatformLabel(platform)}: duplicate prevented (already published).` };
    }
    if (existing.status === "publishing") {
      return { ok: false, mode: "manual", jobId: existing.id, message: `${getPlatformLabel(platform)}: job already publishing; wait for it to complete or cancel it first.` };
    }
    if (existing.status === "action_required") {
      // Allow retry for action_required jobs (manual confirmation needed).
      // Reset the job status to pending so the Dashboard can re-trigger the agent.
      const reset = await prisma.publishingJob.update({ where: { id: existing.id }, data: { status: "pending", errorMessage: null, attempts: { increment: 1 } } });
      await prisma.publishingLog.create({ data: { jobId: reset.id, level: "warn", message: "Action_required job reset to pending for retry." } });
      // Fall through to the pending/reschedule path below.
    }
    if (["pending", "scheduled"].includes(existing.status)) {
      // Allow reschedule/update of same logical job.
      const updated = await prisma.publishingJob.update({ where: { id: existing.id }, data: { status: desiredStatus, scheduledFor: scheduledFor ?? null, errorMessage: null, startedAt: null, completedAt: null, socialAccountId: account.id } });
      await prisma.publishingLog.create({ data: { jobId: updated.id, level: "info", message: scheduledFor ? `Rescheduled for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` : "Job already queued for local agent pickup." } });
      if (!scheduledFor) {
        const started = startAgentForJob(updated.id, platform, autoStartAgent);
        await prisma.publishingLog.create({ data: { jobId: updated.id, level: "info", message: started.message } });
        return { ok: true, mode: "manual", jobId: updated.id, message: started.message };
      }
      return { ok: true, mode: "manual", jobId: updated.id, message: `${getPlatformLabel(platform)}: scheduled for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` };
    }
    // failed/cancelled-like reuse
    const updated = await prisma.publishingJob.update({ where: { id: existing.id }, data: { status: desiredStatus, scheduledFor: scheduledFor ?? null, errorMessage: null, startedAt: null, completedAt: null, socialAccountId: account.id } });
    await prisma.publishingLog.create({ data: { jobId: updated.id, level: "info", message: scheduledFor ? `Retry/reschedule set for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` : "Retry queued for local agent pickup." } });
    if (!scheduledFor) {
      const started = startAgentForJob(updated.id, platform, autoStartAgent);
      await prisma.publishingLog.create({ data: { jobId: updated.id, level: "info", message: started.message } });
      return { ok: true, mode: "manual", jobId: updated.id, message: started.message };
    }
    return { ok: true, mode: "manual", jobId: updated.id, message: `${getPlatformLabel(platform)}: scheduled for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` };
  }

  const job = await prisma.publishingJob.create({ data: { postId: post.id, socialAccountId: account.id, status: desiredStatus, scheduledFor: scheduledFor ?? null, dedupeKey, attempts: 0 } });
  await prisma.publishingLog.create({ data: { jobId: job.id, level: "info", message: scheduledFor ? `Publishing job scheduled for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` : `Publishing job queued for ${getPlatformLabel(platform)}.` } });

  if (!scheduledFor) {
    const started = startAgentForJob(job.id, platform, autoStartAgent);
    await prisma.publishingLog.create({ data: { jobId: job.id, level: "info", message: started.message } });
    return { ok: true, mode: "manual", jobId: job.id, message: `${started.message} Manual final confirmation may be required; no post is marked published without verification.` };
  }

  return { ok: true, mode: "manual", jobId: job.id, message: `${getPlatformLabel(platform)}: scheduled for ${formatInTimeZone(scheduledFor, timeZone)} (${timeZone}).` };
}

export async function createPublishingJobForPost(input: { postId: string; platform: Platform; confirm: boolean }): Promise<PublishActionState> {
  const batch = await createPublishingJobsForPost({ postId: input.postId, platforms: [input.platform], confirm: input.confirm });
  const first = batch.results[0];
  return { ok: first?.ok ?? batch.ok, message: first?.message ?? batch.message, jobId: first?.jobId };
}

export async function createPublishingJobsForPost(input: { postId: string; platforms: Platform[]; confirm: boolean; scheduledFor?: Date | null }): Promise<PublishBatchResult> {
  const { user, post } = await assertPostOwnedByCurrentUser(input.postId);
  if (!input.confirm) return { ok: false, message: "Explicit owner approval is required before publishing.", results: [] };
  const requested = Array.from(new Set(input.platforms));
  if (requested.length === 0) return { ok: false, message: "Select at least one platform.", results: [] };
  if (input.scheduledFor && input.scheduledFor.getTime() <= Date.now()) {
    return { ok: false, message: "Scheduled time must be in the future.", results: [] };
  }

  const settings = await getEffectiveSettings(user.id);
  const results: PublishBatchResult["results"] = [];
  for (const platform of requested) {
    const r = await createOrReuseJobForPlatform({ userId: user.id, post: { ...post, targetPlatforms: post.targetPlatforms as Platform[] }, platform, scheduledFor: input.scheduledFor ?? null, autoStartAgent: settings.autoStartAgent, timeZone: settings.timeZone });
    results.push({ platform, ok: r.ok, message: r.message, jobId: r.jobId, mode: r.mode });
    await createNotification({
      userId: user.id,
      type: input.scheduledFor ? (r.ok ? "scheduled" : "schedule_failed") : (r.ok ? "queued" : "publish_failed"),
      title: input.scheduledFor ? (r.ok ? "Post scheduled" : "Scheduling failed") : (r.ok ? "Publishing started" : "Publishing failed to start"),
      message: `${getPlatformLabel(platform)}: ${r.message}`,
      href: "/#publishing",
      metadata: { postId: post.id, jobId: r.jobId ?? null, platform },
    });
  }


  const anyStarted = results.some((r) => r.ok);
  await prisma.post.update({ where: { id: post.id }, data: { status: anyStarted ? (input.scheduledFor ? "scheduled" : "pending") : (post.status as never), scheduledFor: input.scheduledFor ?? (anyStarted ? null : post.scheduledFor) } }).catch(() => {});

  const message = results.map((r) => r.message).join(" ");
  return { ok: anyStarted && results.every((r) => r.ok), message: message || "No publishing jobs were created.", results };
}

export async function schedulePublishingJobsForPost(input: { postId: string; platforms: Platform[]; scheduledForLocal: string; timeZone?: string; confirm: boolean }) {
  const user = await getCurrentUser();
  const settings = await getEffectiveSettings(user.id);
  const when = parseDateTimeLocalAsTimeZone(input.scheduledForLocal, input.timeZone || settings.timeZone);
  if (!when) return { ok: false, message: "Invalid schedule date/time.", results: [] as PublishBatchResult["results"] };
  return createPublishingJobsForPost({ postId: input.postId, platforms: input.platforms, confirm: input.confirm, scheduledFor: when });
}

export async function cancelScheduledJobForUser(jobId: string) {
  const user = await getCurrentUser();
  const job = await prisma.publishingJob.findFirst({ where: { id: jobId, post: { authorId: user.id } }, include: { post: { select: { id: true } } } });
  if (!job) return { ok: false, message: "Job not found." };
  if (job.status === "published") return { ok: false, message: "Published jobs cannot be cancelled." };
  if (job.status === "publishing") return { ok: false, message: "A publishing job that is already running cannot be cancelled." };
  await prisma.publishingJob.update({ where: { id: job.id }, data: { status: "failed", errorMessage: "Cancelled by owner before publishing.", completedAt: new Date(), scheduledFor: null } });
  await prisma.publishingLog.create({ data: { jobId: job.id, level: "warn", message: "Scheduled job cancelled by owner before publishing." } });
  await prisma.post.update({ where: { id: job.postId }, data: { status: "draft", scheduledFor: null } }).catch(() => {});
  await createNotification({ userId: user.id, type: "schedule_cancelled", title: "Scheduled post cancelled", message: "A scheduled publishing job was cancelled before publishing.", href: "/#scheduler", metadata: { postId: job.postId, jobId: job.id, platform: null } });
  return { ok: true, message: "Scheduled job cancelled." };
}

export async function recordPublishingJobResult(jobId: string, result: { status: PublishingJobStatus; externalPostId?: string; publishUrl?: string; errorMessage?: string }): Promise<void> {
  const job = await prisma.publishingJob.findUnique({ where: { id: jobId }, include: { post: { select: { authorId: true, title: true } }, socialAccount: { select: { platform: true } } } });
  const postId = job?.postId ?? null;
  await prisma.publishingJob.update({
    where: { id: jobId },
    data: { status: result.status, externalPostId: result.externalPostId, publishUrl: result.publishUrl, errorMessage: result.errorMessage, completedAt: ["published", "failed"].includes(result.status) ? new Date() : null },
  });
  await prisma.publishingLog.create({ data: { jobId, level: result.status === "failed" ? "error" : "info", message: result.errorMessage || `Recorded ${result.status} result for job ${jobId}` } });
  if (job && ["published", "failed", "action_required"].includes(result.status)) {
    await createNotification({
      userId: job.post.authorId,
      type: result.status === "published" ? "published" : result.status === "failed" ? "publish_failed" : "action_required",
      title: result.status === "published" ? "Post published" : result.status === "failed" ? "Publishing failed" : "Manual action required",
      message: `${getPlatformLabel(job.socialAccount.platform)}: ${job.post.title?.trim() || "Untitled post"} - ${result.errorMessage || result.status.replace("_", " ")}`,
      href: "/#publishing",
      metadata: { postId, jobId, platform: job.socialAccount.platform, publishUrl: result.publishUrl ?? null },
    });
  }
}

export async function getPublishingJobsForUser() {
  const user = await getCurrentUser();
  return prisma.publishingJob.findMany({
    where: { post: { authorId: user.id } },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { post: { select: { id: true, title: true, content: true } }, socialAccount: { select: { platform: true, displayName: true } }, logs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
}

export async function markJobLog(jobId: string, level: "info" | "warn" | "error", message: string, metadata?: Prisma.InputJsonValue) {
  await prisma.publishingLog.create({ data: { jobId, level, message, metadata: metadata ?? undefined } });
}
