import type { Platform } from "@/src/modules/social-accounts";
export type { Platform };

export type PublishJobId = string;

export type PublishStatus = "queued" | "running" | "succeeded" | "failed";

export interface PublishTarget {
  socialAccountId: string;
  externalPostId?: string;
}

export interface PublishJob {
  id: PublishJobId;
  postId: string;
  status: PublishStatus;
  targets: PublishTarget[];
  attempts: number;
  createdAt: Date;
  completedAt: Date | null;
}

export type PublishingEventKind = "published" | "scheduled" | "queued" | "failed" | "action_required";

export interface PublishingEvent {
  id: string;
  kind: PublishingEventKind;
  title: string;
  platform: Platform;
  timestamp: string;
}

