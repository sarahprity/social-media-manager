import "server-only";

import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import type { Platform } from "@/src/modules/social-accounts";
import type { Prisma } from "@/prisma/generated/client";

export type DashboardPost = {
  id: string;
  title: string | null;
  content: string;
  platforms: Platform[];
  scheduledFor: Date | null;
  status: "draft" | "pending" | "scheduled" | "publishing" | "action_required" | "published" | "failed";
  createdAt: Date;
  likes: number;
  comments: number;
  latestJob: {
    id: string;
    platform: Platform;
    status: "pending" | "scheduled" | "publishing" | "action_required" | "published" | "failed";
    publishUrl: string | null;
    errorMessage: string | null;
    scheduledFor: Date | null;
  } | null;
  filters: {
    platform?: Platform;
    startDate?: Date;
    endDate?: Date;
  };
};

export type DashboardStats = {
  total: number;
  published: number;
  scheduled: number;
  failed: number;
  drafts: number;
};

export type DashboardAccount = {
  id: string;
  platform: Platform;
  displayName: string;
  handle: string;
  followers: number;
  status: "connected" | "expired";
};

export type DashboardActivity = {
  id: string;
  kind: "published" | "scheduled" | "queued" | "failed" | "action_required";
  title: string;
  platform: Platform;
  timestamp: Date;
};

export async function getDashboardData(filter: { platform?: string; startDate?: string; endDate?: string; postId?: string } = {}) {
  const user = await getCurrentUser();

  const where: Prisma.PostWhereInput = { authorId: user.id };
  if (filter.postId) where.id = filter.postId;

  if (filter.platform) {
    where.targetPlatforms = { has: filter.platform as Platform };
  }

  if (filter.startDate) {
    where.createdAt = { gte: new Date(filter.startDate) };
  }
  if (filter.endDate) {
    where.createdAt = Object.assign({}, where.createdAt, { lte: new Date(filter.endDate) });
  }

  const [posts, accounts, jobs] = await Promise.all([
    prisma.post.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        content: true,
        targetPlatforms: true,
        status: true,
        scheduledFor: true,
        likes: true,
        comments: true,
        createdAt: true,
        publishingJobs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            publishUrl: true,
            errorMessage: true,
            scheduledFor: true,
            socialAccount: { select: { platform: true } },
          },
        },
      },
    }),
    prisma.socialAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ platform: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        platform: true,
        displayName: true,
        handle: true,
        followerCount: true,
        status: true,
      },
    }),
    prisma.publishingJob.findMany({
      where: { post: { authorId: user.id } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        status: true,
        createdAt: true,
        post: { select: { title: true, content: true } },
        socialAccount: { select: { platform: true } },
      },
    }),
  ]);

  const stats: DashboardStats = {
    total: posts.length,
    published: posts.filter((p) => p.status === "published").length,
    scheduled: posts.filter((p) => p.status === "scheduled").length,
    failed: posts.filter((p) => p.status === "failed").length,
    drafts: posts.filter((p) => p.status === "draft").length,
  };

  const recentPosts: DashboardPost[] = posts.map((p) => ({
    id: p.id,
    title: p.title,
    content: p.content,
    platforms: p.targetPlatforms as Platform[],
    scheduledFor: p.scheduledFor,
    status: p.status,
    likes: p.likes ?? 0,
    comments: p.comments ?? 0,
    createdAt: p.createdAt,
    filters: {
      platform: filter.platform ? (filter.platform as Platform) : undefined,
      startDate: filter.startDate ? new Date(filter.startDate) : undefined,
      endDate: filter.endDate ? new Date(filter.endDate) : undefined,
    },
    latestJob: p.publishingJobs[0]
      ? {
          id: p.publishingJobs[0].id,
          platform: p.publishingJobs[0].socialAccount.platform as Platform,
          status: p.publishingJobs[0].status as "pending" | "scheduled" | "publishing" | "action_required" | "published" | "failed",
          publishUrl: p.publishingJobs[0].publishUrl,
          errorMessage: p.publishingJobs[0].errorMessage,
          scheduledFor: p.publishingJobs[0].scheduledFor,
        }
      : null,
  }));

  const mappedAccounts: DashboardAccount[] = accounts.map((a) => ({
    id: a.id,
    platform: a.platform as Platform,
    displayName: a.displayName,
    handle: a.handle,
    followers: a.followerCount,
    status: a.status,
  }));

  const activity: DashboardActivity[] = jobs.map((j) => ({
    id: j.id,
    kind:
      j.status === "published"
        ? "published"
        : j.status === "scheduled"
          ? "scheduled"
          : j.status === "failed"
            ? "failed"
            : j.status === "action_required"
              ? "action_required"
              : "queued",
    title: j.post.title?.trim() || j.post.content.slice(0, 60) || "Untitled post",
    platform: j.socialAccount.platform as Platform,
    timestamp: j.createdAt,
  }));

  return { user, stats, recentPosts, accounts: mappedAccounts, activity };
}