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

export type AccountConnectionState =
  | "not_connected"
  | "connecting"
  | "connected"
  | "verification_unsupported"
  | "needs_reconnect";

export interface AccountConnectionRecord {
  platform: Platform;
  state: AccountConnectionState;
  accountId: string | null;
  displayName: string | null;
  handle: string | null;
  followerCount: number;
  status: "connected" | "expired" | null;
  lastVerifiedAt: string | null;
  profilePath: string;
  message: string | null;
}
