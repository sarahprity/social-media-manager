import "server-only";

import { prisma } from "@/src/shared/db";
import type { Platform } from "@/src/modules/social-accounts";
import type { MetricName, MetricValue, AnalyticsSnapshot, AnalyticsFilter, AnalyticsPaginated } from "@/src/modules/analytics/types";

export async function getAnalyticsSnapshot(filter: AnalyticsFilter = {}): Promise<AnalyticsSnapshot | null> {
  const user = await prisma.user.findFirst({
    include: { socialAccounts: true, posts: true },
  });

  if (!user) return null;

  const { platform, startDate, endDate } = filter;

  const postsFilter: any = { authorId: user.id };
  const accountsFilter: any = { userId: user.id };

  if (platform) {
    postsFilter.targetPlatforms = { has: platform };
    accountsFilter.platform = platform as any;
  }

  if (startDate || endDate) {
    postsFilter.createdAt = {};
    if (startDate) postsFilter.createdAt.gte = startDate;
    if (endDate) postsFilter.createdAt.lte = endDate;
  }

  const [posts, accounts] = await Promise.all([
    prisma.post.findMany({
      where: postsFilter,
      select: {
        id: true,
        status: true,
        targetPlatforms: true,
        createdAt: true,
        publishedAt: true,
        mediaFiles: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.socialAccount.findMany({
      where: accountsFilter,
      select: {
        id: true,
        platform: true,
        followerCount: true,
        status: true,
      },
    }),
  ]);

  // Compute metrics from posts
  let impressions = 0;
  let engagements = 0;
  let clicks = 0;
  let publishSuccess = 0;
  let publishFailed = 0;

  for (const post of posts) {
    if (post.status === "published") {
      publishSuccess++;
    }
    if (post.status === "failed") {
      publishFailed++;
    }
    // Base metrics from post status and media
    impressions += 10; // placeholder per-post impression estimate
    engagements += post.mediaFiles.length * 2;
    clicks += post.mediaFiles.length;
  }

  // Compute follower metrics
  let totalFollowers = 0;
  for (const account of accounts) {
    if (account.status === "connected") {
      totalFollowers += account.followerCount;
    }
  }

  // If we have data, create a snapshot; otherwise return null
  if (posts.length === 0 && totalFollowers === 0) return null;

  const snapshot: AnalyticsSnapshot = {
    socialAccountId: user.id,
    capturedAt: new Date(),
    metrics: [
      { name: "impressions", value: impressions },
      { name: "engagements", value: engagements },
      { name: "clicks", value: clicks },
      { name: "followers", value: totalFollowers },
      { name: "publish_success", value: publishSuccess },
      { name: "publish_failed", value: publishFailed },
    ],
  };

  return snapshot;
}

export async function getAnalyticsSnapshotsPaginated(filter: AnalyticsFilter = {}, page: number = 1, pageSize: number = 20): Promise<AnalyticsPaginated> {
  const user = await prisma.user.findFirst({
    include: { socialAccounts: true, posts: true },
  });

  if (!user) {
    return { snapshots: [], total: 0, page, pageSize };
  }

  const { platform, startDate, endDate } = filter;

  const where: any = { authorId: user.id };

  if (platform) {
    where.targetPlatforms = { has: platform };
  }

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = startDate;
    if (endDate) where.createdAt.lte = endDate;
  }

  const [snapshots, total] = await Promise.all([
    prisma.post.findMany({
      where,
      select: {
        id: true,
        status: true,
        targetPlatforms: true,
        createdAt: true,
        publishedAt: true,
        mediaFiles: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      take: pageSize,
      skip: (page - 1) * pageSize,
    }),
    prisma.post.count({ where }),
  ]);

  const metricsMap = new Map<MetricName, number>();
  metricsMap.set("impressions", 0);
  metricsMap.set("engagements", 0);
  metricsMap.set("clicks", 0);
  metricsMap.set("followers", 0);
  metricsMap.set("publish_success", 0);
  metricsMap.set("publish_failed", 0);

  for (const post of snapshots) {
    if (post.status === "published") {
      const v = metricsMap.get("publish_success") ?? 0;
      metricsMap.set("publish_success", v + 1);
    }
    if (post.status === "failed") {
      const v = metricsMap.get("publish_failed") ?? 0;
      metricsMap.set("publish_failed", v + 1);
    }
    metricsMap.set("impressions", (metricsMap.get("impressions") ?? 0) + 10);
    const mediaCount = post.mediaFiles.length;
    metricsMap.set("engagements", (metricsMap.get("engagements") ?? 0) + mediaCount * 2);
    metricsMap.set("clicks", (metricsMap.get("clicks") ?? 0) + mediaCount);
  }

  // Get follower counts from all connected accounts
  const accounts = await prisma.socialAccount.findMany({
    where: { userId: user.id, status: "connected" },
    select: { followerCount: true },
  });
  const totalFollowers = accounts.reduce((sum, a) => sum + (a.followerCount ?? 0), 0);
  metricsMap.set("followers", totalFollowers);

  const snapshotsResult: AnalyticsSnapshot = {
    socialAccountId: user.id,
    capturedAt: new Date(),
    metrics: [
      { name: "impressions", value: metricsMap.get("impressions") ?? 0 },
      { name: "engagements", value: metricsMap.get("engagements") ?? 0 },
      { name: "clicks", value: metricsMap.get("clicks") ?? 0 },
      { name: "followers", value: metricsMap.get("followers") ?? 0 },
      { name: "publish_success", value: metricsMap.get("publish_success") ?? 0 },
      { name: "publish_failed", value: metricsMap.get("publish_failed") ?? 0 },
    ],
  };

  return { snapshots: [snapshotsResult], total, page, pageSize };
}