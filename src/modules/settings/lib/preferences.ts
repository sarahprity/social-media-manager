export const PLATFORM_OPTIONS = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"] as const;

export type PlatformPreference = (typeof PLATFORM_OPTIONS)[number];

export type StoredNotificationPreferences = {
  notifyPublishSuccess: boolean;
  notifyPublishFailure: boolean;
  notifyScheduleChanges: boolean;
} | null;

const FALLBACK_TIME_ZONES = [
  "Asia/Dhaka",
  "UTC",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
];

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function availableTimeZones(): string[] {
  const supported = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const zones = supported.length > 0 ? supported : FALLBACK_TIME_ZONES;
  return Array.from(new Set(["Asia/Dhaka", ...zones]));
}

export function normalizePlatforms(values: unknown): PlatformPreference[] {
  if (!Array.isArray(values)) return [];
  return Array.from(new Set(values.filter((v): v is PlatformPreference => typeof v === "string" && (PLATFORM_OPTIONS as readonly string[]).includes(v))));
}

export function notificationPreferenceForType(type: string): keyof NonNullable<StoredNotificationPreferences> | null {
  if (type === "published") return "notifyPublishSuccess";
  if (["publish_failed", "action_required", "failed"].includes(type)) return "notifyPublishFailure";
  if (["scheduled", "schedule_failed", "schedule_cancelled", "schedule_missed", "queued"].includes(type)) return "notifyScheduleChanges";
  return null;
}

export function notificationEnabled(preferences: StoredNotificationPreferences, type: string): boolean {
  const key = notificationPreferenceForType(type);
  if (!key) return true;
  if (!preferences) return true;
  return preferences[key];
}

export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < 12) return "Use at least 12 characters.";
  if (password.length > 200) return "Password is too long.";
  if (password !== confirmation) return "Passwords do not match.";
  return null;
}
