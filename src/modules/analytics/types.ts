export type MetricName = "impressions" | "engagements" | "clicks" | "followers";

export interface MetricValue {
  name: MetricName;
  value: number;
}

export interface AnalyticsSnapshot {
  socialAccountId: string;
  capturedAt: Date;
  metrics: MetricValue[];
}
