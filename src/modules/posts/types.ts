import type { Platform } from "@/src/modules/social-accounts";

export type PostId = string;

export type PostStatus = "draft" | "scheduled" | "published" | "failed";

export interface Post {
  id: PostId;
  authorId: string;
  content: string;
  status: PostStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PostSummary {
  id: PostId;
  title: string;
  platforms: Platform[];
  scheduledFor: string | null;
  status: PostStatus;
}

export interface PostStats {
  total: number;
  published: number;
  scheduled: number;
  failed: number;
}
