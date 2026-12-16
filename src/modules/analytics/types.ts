export type AnalyticsMetricName = "likes" | "comments" | "shares" | "views" | "engagement_rate";

export interface AnalyticsSnapshotRow {
  id: string;
  platform: string;
  capturedAt: string;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  engagementRate: number | null;
  status: "collected" | "unavailable" | "failed";
  message?: string | null;
  postId?: string | null;
  postTitle?: string | null;
  publishUrl?: string | null;
}

export interface AnalyticsSummary {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  engagementRate: number | null;
  postsTracked: number;
  lastSyncAt: string | null;
}

export interface AnalyticsTrendPoint {
  date: string;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  engagementRate: number | null;
}

export interface TopPostRow {
  postId: string;
  title: string;
  platform: string;
  publishUrl: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  engagementRate: number | null;
  capturedAt: string | null;
  status: "collected" | "unavailable" | "failed";
}

export interface AnalyticsDashboardData {
  summary: AnalyticsSummary;
  trend: AnalyticsTrendPoint[];
  topPosts: TopPostRow[];
  snapshots: AnalyticsSnapshotRow[];
  platforms: string[];
  accountStatuses: Array<{ platform: string; status: "connected" | "expired"; displayName: string }>;
  agent: { ok: boolean; message: string };
  warnings: string[];
}
