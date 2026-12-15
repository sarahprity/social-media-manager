import "server-only";

import type { Page } from "playwright";
import type { Prisma, PublishingJobStatus } from "@/prisma/generated/client";
import type { Platform } from "@/src/modules/social-accounts";

export type PublishJobPayload = {
  jobId: string;
  postId: string;
  platform: Platform;
  accountDisplayName: string;
  content: string;
  title: string | null;
  media: Array<{ id: string; kind: "image" | "video" | "document"; url: string; mimeType: string }>;
};

export type PublishResult =
  | { status: "published"; publishUrl?: string | null; externalPostId?: string | null; message: string }
  | { status: "action_required"; message: string; publishUrl?: string | null }
  | { status: "failed"; message: string };

export interface PlatformPublisher {
  platform: Platform;
  publish(input: { page: Page; job: PublishJobPayload; log: (message: string, metadata?: Prisma.InputJsonValue) => Promise<void> }): Promise<PublishResult>;
  recordResult(jobId: string, result: { status: PublishingJobStatus; externalPostId?: string; publishUrl?: string; errorMessage?: string }): Promise<void>;
}

