import "server-only";

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { checkLocalPublishingAgent } from "@/src/modules/publishing/server/agent-check";
import type { Platform } from "@/src/modules/social-accounts";
import type { AnalyticsDashboardData, AnalyticsSnapshotRow, AnalyticsTrendPoint, TopPostRow } from "../types";

export type AnalyticsFilter = { platform?: string; startDate?: string; endDate?: string };

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}
function endOfDay(d: Date) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

function toNum(v: number | null | undefined): number | null { return typeof v === "number" && Number.isFinite(v) ? v : null; }
function avg(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Number((nums.reduce((a,b)=>a+b,0)/nums.length).toFixed(2));
}
function sum(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((a,b)=>a+b,0);
}

export async function getAnalyticsDashboardData(filter: AnalyticsFilter = {}): Promise<AnalyticsDashboardData> {
  const user = await getCurrentUser();
  const platform = filter.platform && ["facebook","x","instagram","linkedin","tiktok","youtube"].includes(filter.platform) ? (filter.platform as Platform) : undefined;
  const start = parseDate(filter.startDate);
  const end = parseDate(filter.endDate) ? endOfDay(parseDate(filter.endDate)!) : undefined;

  const where: Record<string, unknown> = { userId: user.id };
  if (platform) where.platform = platform;
  if (start || end) where.capturedAt = { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) };

  const [accounts, snapshots, latestAny] = await Promise.all([
    prisma.socialAccount.findMany({ where: { userId: user.id }, select: { platform: true, status: true, displayName: true } }),
    prisma.analyticsSnapshot.findMany({
      where,
      orderBy: { capturedAt: "desc" },
      take: 500,
      include: { post: { select: { id: true, title: true, content: true } }, publishingJob: { select: { publishUrl: true } } },
    }),
    prisma.analyticsSnapshot.findFirst({ where: { userId: user.id, ...(platform ? { platform } : {}) }, orderBy: { capturedAt: "desc" }, select: { capturedAt: true } }),
  ]);

  const rows: AnalyticsSnapshotRow[] = snapshots.map((s) => ({
    id: s.id,
    platform: s.platform,
    capturedAt: s.capturedAt.toISOString(),
    likes: toNum(s.likes),
    comments: toNum(s.comments),
    shares: toNum(s.shares),
    views: toNum(s.views),
    engagementRate: toNum(s.engagementRate),
    status: (s.status as "collected" | "unavailable" | "failed") ?? "unavailable",
    message: s.message,
    postId: s.postId,
    postTitle: s.post?.title?.trim() || s.post?.content?.slice(0, 60) || null,
    publishUrl: s.publishingJob?.publishUrl ?? null,
  }));

  const collected = rows.filter((r) => r.status === "collected");
  const summary = {
    likes: sum(collected.map((r) => r.likes)),
    comments: sum(collected.map((r) => r.comments)),
    shares: sum(collected.map((r) => r.shares)),
    views: sum(collected.map((r) => r.views)),
    engagementRate: avg(collected.map((r) => r.engagementRate)),
    postsTracked: new Set(rows.map((r) => r.postId).filter(Boolean)).size,
    lastSyncAt: latestAny?.capturedAt?.toISOString() ?? null,
  };

  const byDay = new Map<string, AnalyticsSnapshotRow[]>();
  for (const r of rows) {
    const day = r.capturedAt.slice(0,10);
    const arr = byDay.get(day) ?? [];
    arr.push(r);
    byDay.set(day, arr);
  }
  const trend: AnalyticsTrendPoint[] = Array.from(byDay.entries())
    .sort((a,b)=>a[0].localeCompare(b[0]))
    .map(([date, items]) => {
      const c = items.filter((i) => i.status === "collected");
      return { date, likes: sum(c.map(i=>i.likes)), comments: sum(c.map(i=>i.comments)), shares: sum(c.map(i=>i.shares)), views: sum(c.map(i=>i.views)), engagementRate: avg(c.map(i=>i.engagementRate)) };
    });

  const latestByPost = new Map<string, AnalyticsSnapshotRow>();
  for (const r of rows) {
    if (!r.postId) continue;
    const existing = latestByPost.get(r.postId);
    if (!existing || existing.capturedAt < r.capturedAt) latestByPost.set(r.postId, r);
  }
  const topPosts: TopPostRow[] = Array.from(latestByPost.values())
    .sort((a,b) => {
      const score = (r: AnalyticsSnapshotRow) => (r.likes ?? 0) + (r.comments ?? 0) + (r.shares ?? 0) + (r.views ?? 0);
      return score(b) - score(a);
    })
    .slice(0, 10)
    .map((r) => ({ postId: r.postId!, title: r.postTitle || "Untitled post", platform: r.platform, publishUrl: r.publishUrl ?? null, likes: r.likes, comments: r.comments, shares: r.shares, views: r.views, engagementRate: r.engagementRate, capturedAt: r.capturedAt, status: r.status }));

  const agent = checkLocalPublishingAgent();
  const warnings: string[] = [];
  const disconnected = accounts.filter((a) => a.status !== "connected");
  if (disconnected.length > 0) warnings.push(`Disconnected accounts: ${disconnected.map((a)=>a.platform).join(", ")}. Metrics for disconnected accounts are unavailable until reconnected.`);
  if (!agent.ok) warnings.push(`Local analytics agent unavailable: ${agent.message}`);
  if (rows.length === 0) warnings.push("No analytics snapshots collected yet. Use Refresh Analytics after a published post URL exists.");

  return {
    summary,
    trend,
    topPosts,
    snapshots: rows.slice(0, 50),
    platforms: ["facebook","x","instagram","linkedin","tiktok","youtube"],
    accountStatuses: accounts.map((a) => ({ platform: a.platform, status: a.status as "connected" | "expired", displayName: a.displayName })),
    agent,
    warnings,
  };
}

function makeAgentLogPath() {
  const logsDir = path.join(process.cwd(), ".local", "agent-logs");
  fs.mkdirSync(logsDir, { recursive: true });
  return path.join(logsDir, `analytics-refresh.log`);
}

export async function startAnalyticsRefresh(platform?: string): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  const preflight = checkLocalPublishingAgent();
  if (!preflight.ok) return preflight;

  const logPath = makeAgentLogPath();
  let out: number; let err: number;
  try { out = fs.openSync(logPath, "a"); err = fs.openSync(logPath, "a"); }
  catch (e) { return { ok: false, message: `Could not open analytics log file: ${e instanceof Error ? e.message : String(e)}` }; }

  try {
    const isWin = process.platform === "win32";
    const cmd = isWin ? (process.env.ComSpec || "cmd.exe") : "npm";
    const args = isWin
      ? ["/d", "/s", "/c", "npm", "run", "agent", "--", "analytics", "--user", user.id, ...(platform ? ["--platform", platform] : [])]
      : ["run", "agent", "--", "analytics", "--user", user.id, ...(platform ? ["--platform", platform] : [])];
    const child = spawn(cmd, args, { cwd: process.cwd(), detached: true, stdio: ["ignore", out, err], env: { ...process.env }, windowsHide: false });
    child.on("error", () => {});
    child.unref();
    return { ok: true, message: `Analytics refresh started in local browser agent (log: ${logPath}).` };
  } catch (e) {
    return { ok: false, message: `Could not start analytics agent: ${e instanceof Error ? e.message : String(e)}` };
  } finally {
    try { fs.closeSync(out); } catch {}
    try { fs.closeSync(err); } catch {}
  }
}
