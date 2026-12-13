import type { Platform } from "./types";

export const platformLabels: Record<Platform, string> = {
  facebook: "Facebook",
  x: "X",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export function getPlatformLabel(platform: Platform): string {
  return platformLabels[platform];
}
