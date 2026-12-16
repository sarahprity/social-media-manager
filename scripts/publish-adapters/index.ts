import { facebookAdapter } from "./facebook";
import type { PublishAdapter } from "./types";

export function getPublishAdapter(platform: string): PublishAdapter | null {
  switch (platform) {
    case "facebook":
      return facebookAdapter;
    default:
      return null;
  }
}

export type { PublishAdapter, PublishAdapterResult, PublishTarget } from "./types";
