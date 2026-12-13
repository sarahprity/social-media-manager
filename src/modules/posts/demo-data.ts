import type { PostStats, PostSummary } from "./types";

export const demoPostStats: PostStats = {
  total: 128,
  published: 86,
  scheduled: 31,
  failed: 11,
};

export const demoPosts: PostSummary[] = [
  {
    id: "post_1042",
    title: "Autumn product launch teaser",
    platforms: ["facebook", "x"],
    scheduledFor: "Dec 15, 2026 · 09:30",
    status: "scheduled",
  },
  {
    id: "post_1041",
    title: "Behind the scenes: studio tour",
    platforms: ["tiktok"],
    scheduledFor: null,
    status: "published",
  },
  {
    id: "post_1040",
    title: "Customer story: Atlas Co.",
    platforms: ["facebook", "instagram"],
    scheduledFor: null,
    status: "published",
  },
  {
    id: "post_1039",
    title: "Holiday giveaway announcement",
    platforms: ["x", "tiktok"],
    scheduledFor: "Dec 18, 2026 · 14:00",
    status: "scheduled",
  },
  {
    id: "post_1038",
    title: "Weekly tips: batch your content",
    platforms: ["tiktok"],
    scheduledFor: null,
    status: "failed",
  },
  {
    id: "post_1037",
    title: "New feature spotlight",
    platforms: ["facebook", "x", "instagram"],
    scheduledFor: null,
    status: "published",
  },
];
