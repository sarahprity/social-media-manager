import "server-only";

import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { getPlatformLabel, type Platform } from "@/src/modules/social-accounts";
import type { Prisma, PublishingJobStatus } from "@/prisma/generated/client";
import { facebookPublisher } from "./adapters";

const PUBLISHABLE: Platform[] = ["facebook"]; // Phase 2: Facebook first

export type PublishActionState = { ok: boolean; message: string; jobId?: string };

function profileLockPath(platform: Platform) {
  return path.join(process.cwd(), ".local", "browser-profiles", platform, "SingletonLock");
}

function isProfileLocked(platform: Platform) {
  try {
    const p = profileLockPath(platform);
    // On Windows the lock may exist as file; on some cases as symlink-like. Best effort.
    if (fs.existsSync(p)) return true;
  } catch { /* ignore */ }
  return false;
}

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

export async function createPublishingJobForPost(input: { postId: string; platform: Platform; confirm: boolean }): Promise<PublishActionState> {
  const { user, post } = await assertPostOwnedByCurrentUser(input.postId);
  const platform = input.platform;
  if (!PUBLISHABLE.includes(platform)) {
    return { ok: false, message: `${getPlatformLabel(platform)} publishing is not enabled yet. Facebook is supported first.` };
  }
  if (!input.confirm) {
    return { ok: false, message: "Explicit owner approval is required before publishing." };
  }
  if (post.targetPlatforms.length > 0 && !post.targetPlatforms.includes(platform)) {
    return { ok: false, message: `${getPlatformLabel(platform)} is not selected on this post.` };
  }

  const account = await prisma.socialAccount.findFirst({ where: { userId: user.id, platform, status: "connected" } });
  if (!account) {
    return { ok: false, message: `${getPlatformLabel(platform)} is not connected/verified. Connect and verify first.` };
  }

  if (isProfileLocked(platform)) {
    return { ok: false, message: `${getPlatformLabel(platform)} browser profile appears to be in use. Close the agent browser for this platform, then retry.` };
  }

  const mediaIds = post.mediaFiles.map((m) => m.id);
  const dedupeKey = makeDedupeKey(post.id, platform, post.content, mediaIds);

  const existing = await prisma.publishingJob.findUnique({ where: { dedupeKey } });
  if (existing) {
    if (existing.status === "published") {
      return { ok: false, message: "Duplicate prevented: this exact post was already published to this platform.", jobId: existing.id };
    }
    if (["pending", "publishing", "action_required", "scheduled"].includes(existing.status)) {
      return { ok: false, message: `Duplicate prevented: an existing job is already ${existing.status.replace("_", " ")} for this post/platform.`, jobId: existing.id };
    }
    // failed job can be retried by reusing same job row (no duplicate row)
    const updated = await prisma.publishingJob.update({
      where: { id: existing.id },
      data: { status: "pending", errorMessage: null, startedAt: null, completedAt: null },
    });
    await prisma.publishingLog.create({ data: { jobId: updated.id, level: "info", message: "Retry requested by owner. Reusing existing job to prevent duplicate posting." } });
    await prisma.post.update({ where: { id: post.id }, data: { status: "pending" } });
    return startPublishAgent(updated.id, platform);
  }

  const job = await prisma.publishingJob.create({
    data: {
      postId: post.id,
      socialAccountId: account.id,
      status: "pending",
      dedupeKey,
      attempts: 0,
    },
  });
  await prisma.publishingLog.create({ data: { jobId: job.id, level: "info", message: `Publishing job created for ${getPlatformLabel(platform)}. Awaiting local browser agent.` } });
  await prisma.post.update({ where: { id: post.id }, data: { status: "pending" } });

  return startPublishAgent(job.id, platform);
}

async function recordJobResult(jobId: string, result: { status: PublishingJobStatus; externalPostId?: string; publishUrl?: string; errorMessage?: string }): Promise<void> {
  await prisma.publishingJob.update({
    where: { id: jobId },
    data: {
      status: result.status,
      externalPostId: result.externalPostId,
      publishUrl: result.publishUrl,
      errorMessage: result.errorMessage,
      completedAt: new Date(),
    },
  });
  await prisma.publishingLog.create({
    data: { jobId, level: "info", message: `Recorded ${result.status} result for job ${jobId}` },
  });
}

function startPublishAgent(jobId: string, platform: Platform): PublishActionState {
  const projectRoot = process.cwd();
  const logsDir = path.join(projectRoot, ".local", "agent-logs");
  const logPath = path.join(logsDir, `${platform}-publish.log`);
  try { fs.mkdirSync(logsDir, { recursive: true }); } catch { /* ignore */ }
  const out = fs.openSync(logPath, "a");
  const err = fs.openSync(logPath, "a");
  const cmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const child = spawn(cmd, ["run", "agent", "--", "publish", jobId], {
    cwd: projectRoot,
    detached: true,
    stdio: ["ignore", out, err],
    env: { ...process.env },
    windowsHide: false,
  });
  let spawnError: string | null = null;
  child.on("error", (e) => { spawnError = e.message; });
  child.unref();
  // brief synchronous window for immediate spawn errors
  // (no await sleep in server action; errors will also be logged)
  if (spawnError) {
    return { ok: false, message: `Could not start publishing agent: ${spawnError}`, jobId };
  }
  return { ok: true, message: `${getPlatformLabel(platform)} publishing job queued. A local browser window will open; manual confirmation is required before any final publish action.`, jobId };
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
