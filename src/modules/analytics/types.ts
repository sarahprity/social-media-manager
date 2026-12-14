export type MetricName = "impressions" | "engagements" | "clicks" | "followers" | "publish_success" | "publish_failed";

export interface MetricValue {
  name: MetricName;
  value: number;
}

export interface AnalyticsSnapshot {
  socialAccountId: string;
  capturedAt: Date;
  metrics: MetricValue[];
}

export interface AnalyticsFilter {
  platform?: string;
  startDate?: Date;
  endDate?: Date;
}

export interface AnalyticsPaginated {
  snapshots: AnalyticsSnapshot[];
  total: number;
  page: number;
  pageSize: number;
}
