import type { Platform } from "@/src/modules/social-accounts/types";

export type HealthStatus = {
  ok: boolean;
  message: string;
  checkedAt: string;
  details?: string[];
};

export type SettingsView = {
  profile: {
    name: string;
    email: string;
    displayName: string;
    hasStoredPassword: boolean;
    passwordUpdatedAt: string | null;
  };
  preferences: {
    timeZone: string;
    defaultPlatforms: Platform[];
    requireConfirmation: boolean;
    autoStartAgent: boolean;
    notifyPublishSuccess: boolean;
    notifyPublishFailure: boolean;
    notifyScheduleChanges: boolean;
  };
  health: {
    database: HealthStatus;
    storage: HealthStatus;
    agent: HealthStatus;
  };
  timeZones: string[];
};

export type SettingsActionState = {
  ok: boolean;
  message: string;
};
