import type { PublishingEvent } from "./types";

export const demoPublishingActivity: PublishingEvent[] = [
  {
    id: "evt_501",
    kind: "published",
    title: "New feature spotlight",
    platform: "facebook",
    timestamp: "2 min ago",
  },
  {
    id: "evt_502",
    kind: "scheduled",
    title: "Holiday giveaway announcement",
    platform: "x",
    timestamp: "18 min ago",
  },
  {
    id: "evt_503",
    kind: "published",
    title: "Behind the scenes: studio tour",
    platform: "tiktok",
    timestamp: "1 hr ago",
  },
  {
    id: "evt_504",
    kind: "failed",
    title: "Weekly tips: batch your content",
    platform: "tiktok",
    timestamp: "3 hrs ago",
  },
  {
    id: "evt_505",
    kind: "queued",
    title: "Autumn product launch teaser",
    platform: "facebook",
    timestamp: "5 hrs ago",
  },
];
