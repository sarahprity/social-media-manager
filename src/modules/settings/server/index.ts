import "server-only";

import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { getSettingsHealth } from "./health";
import { availableTimeZones, normalizePlatforms, type PlatformPreference } from "../lib/preferences";
import type { Platform } from "@/src/modules/social-accounts/types";
import type { Prisma } from "@/prisma/generated/client";
import type { SettingsView } from "../types";

export type EffectiveSettings = {
  displayName: string | null;
  timeZone: string;
  defaultPlatforms: PlatformPreference[];
  requireConfirmation: boolean;
  autoStartAgent: boolean;
  notifyPublishSuccess: boolean;
  notifyPublishFailure: boolean;
  notifyScheduleChanges: boolean;
};

const defaults: EffectiveSettings = {
  displayName: null,
  timeZone: "Asia/Dhaka",
  defaultPlatforms: [],
  requireConfirmation: true,
  autoStartAgent: true,
  notifyPublishSuccess: true,
  notifyPublishFailure: true,
  notifyScheduleChanges: true,
};

function parsePlatforms(value: Prisma.JsonValue | null): PlatformPreference[] {
  return normalizePlatforms(value);
}

export async function getEffectiveSettings(userId: string): Promise<EffectiveSettings> {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  if (!row) return { ...defaults, defaultPlatforms: [] };
  return {
    displayName: row.displayName,
    timeZone: row.timeZone,
    defaultPlatforms: parsePlatforms(row.defaultPlatforms),
    requireConfirmation: true,
    autoStartAgent: row.autoStartAgent,
    notifyPublishSuccess: row.notifyPublishSuccess,
    notifyPublishFailure: row.notifyPublishFailure,
    notifyScheduleChanges: row.notifyScheduleChanges,
  };
}

export type SaveSettingsInput = {
  displayName: string;
  timeZone: string;
  defaultPlatforms: PlatformPreference[];
  autoStartAgent: boolean;
  notifyPublishSuccess: boolean;
  notifyPublishFailure: boolean;
  notifyScheduleChanges: boolean;
};

export async function saveUserSettings(userId: string, input: SaveSettingsInput): Promise<void> {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { name: input.displayName } }),
    prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        displayName: input.displayName,
        timeZone: input.timeZone,
        defaultPlatforms: input.defaultPlatforms as unknown as Prisma.InputJsonValue,
        requireConfirmation: true,
        autoStartAgent: input.autoStartAgent,
        notifyPublishSuccess: input.notifyPublishSuccess,
        notifyPublishFailure: input.notifyPublishFailure,
        notifyScheduleChanges: input.notifyScheduleChanges,
      },
      update: {
        displayName: input.displayName,
        timeZone: input.timeZone,
        defaultPlatforms: input.defaultPlatforms as unknown as Prisma.InputJsonValue,
        requireConfirmation: true,
        autoStartAgent: input.autoStartAgent,
        notifyPublishSuccess: input.notifyPublishSuccess,
        notifyPublishFailure: input.notifyPublishFailure,
        notifyScheduleChanges: input.notifyScheduleChanges,
      },
    }),
  ]);
}

export async function getSettingsView(): Promise<SettingsView> {
  const user = await getCurrentUser();
  const [settings, credential, health] = await Promise.all([
    getEffectiveSettings(user.id),
    prisma.ownerCredential.findUnique({ where: { userId: user.id }, select: { updatedAt: true } }),
    Promise.resolve(getSettingsHealth()),
  ]);
  const [database, storage, agent] = await Promise.all([health.database, health.storage, Promise.resolve(health.agent)]);

  return {
    profile: {
      name: user.name,
      email: user.email,
      displayName: settings.displayName?.trim() || user.name,
      hasStoredPassword: Boolean(credential),
      passwordUpdatedAt: credential?.updatedAt.toISOString() ?? null,
    },
    preferences: {
      timeZone: settings.timeZone,
      defaultPlatforms: settings.defaultPlatforms as Platform[],
      requireConfirmation: settings.requireConfirmation,
      autoStartAgent: settings.autoStartAgent,
      notifyPublishSuccess: settings.notifyPublishSuccess,
      notifyPublishFailure: settings.notifyPublishFailure,
      notifyScheduleChanges: settings.notifyScheduleChanges,
    },
    health: { database, storage, agent },
    timeZones: availableTimeZones(),
  };
}
