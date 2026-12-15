export type Platform =
  | "x"
  | "facebook"
  | "instagram"
  | "linkedin"
  | "tiktok"
  | "youtube";

export const ALL_PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];

export const PLATFORM_LABELS: Record<Platform, string> = {
  facebook: "Facebook",
  x: "X",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export type PlatformConfig = {
  platform: Platform;
  label: string;
  loginUrl: string;
  homeUrl: string;
  profilePathHint: string;
  verification: "supported" | "limited";
  notes: string;
};

export const PLATFORM_CONFIGS: Record<Platform, PlatformConfig> = {
  facebook: {
    platform: "facebook",
    label: "Facebook",
    loginUrl: "https://www.facebook.com/login",
    homeUrl: "https://www.facebook.com/",
    profilePathHint: "Facebook profile/page session",
    verification: "supported",
    notes: "Manual login in visible browser. We verify by checking a logged-in Facebook page after you confirm.",
  },
  x: {
    platform: "x",
    label: "X",
    loginUrl: "https://x.com/i/flow/login",
    homeUrl: "https://x.com/home",
    profilePathHint: "X session",
    verification: "supported",
    notes: "Manual login in visible browser. We verify by checking the X home session after you confirm.",
  },
  instagram: {
    platform: "instagram",
    label: "Instagram",
    loginUrl: "https://www.instagram.com/accounts/login/",
    homeUrl: "https://www.instagram.com/",
    profilePathHint: "Instagram session",
    verification: "supported",
    notes: "Manual login in visible browser. We verify by checking an Instagram session after you confirm.",
  },
  linkedin: {
    platform: "linkedin",
    label: "LinkedIn",
    loginUrl: "https://www.linkedin.com/login",
    homeUrl: "https://www.linkedin.com/feed/",
    profilePathHint: "LinkedIn session",
    verification: "supported",
    notes: "Manual login in visible browser. We verify by checking the LinkedIn feed session after you confirm.",
  },
  tiktok: {
    platform: "tiktok",
    label: "TikTok",
    loginUrl: "https://www.tiktok.com/login",
    homeUrl: "https://www.tiktok.com/",
    profilePathHint: "TikTok session",
    verification: "limited",
    notes: "Manual login in visible browser. TikTok login detection can be limited; unverified sessions are not marked connected.",
  },
  youtube: {
    platform: "youtube",
    label: "YouTube",
    loginUrl: "https://accounts.google.com/ServiceLogin?service=youtube",
    homeUrl: "https://studio.youtube.com/",
    profilePathHint: "Google/YouTube session",
    verification: "supported",
    notes: "Manual Google/YouTube login in visible browser. We verify by checking YouTube Studio access after you confirm.",
  },
};
