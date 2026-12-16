import type { Locator, Page } from "playwright";

export type PublishTarget = {
  platform: "facebook" | "x" | "tiktok" | "instagram" | "linkedin" | "youtube";
  jobId: string;
  postId: string;
  content: string;
  title: string | null;
  mediaFiles: string[]; // local temp file paths
};

export type PublishAdapterResult =
  | { status: "action_required"; message: string; publishUrl?: string | null }
  | { status: "failed"; message: string }
  | { status: "published"; message: string; publishUrl?: string | null; externalPostId?: string | null };

export interface PublishAdapter {
  platform: PublishTarget["platform"];
  mode: "manual" | "automatic";
  publish(input: { page: Page; target: PublishTarget; log: (level: "info" | "warn" | "error", message: string, metadata?: unknown) => Promise<void> }): Promise<PublishAdapterResult>;
}

export type { Locator, Page };
