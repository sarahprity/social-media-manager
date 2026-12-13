export type SocialAccountId = string;

export type Platform =
  | "x"
  | "facebook"
  | "instagram"
  | "linkedin"
  | "tiktok"
  | "youtube";

export type SocialAccountStatus = "connected" | "expired";

export interface SocialAccount {
  id: SocialAccountId;
  ownerId: string;
  platform: Platform;
  displayName: string;
  handle: string;
  followers: number;
  status: SocialAccountStatus;
  connectedAt: Date;
  expiresAt: Date | null;
}
