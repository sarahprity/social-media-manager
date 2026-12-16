"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import { verifyOwnerCredentials } from "@/src/modules/auth/server/session";
import { hashPassword } from "../lib/password";
import { isValidTimeZone, normalizePlatforms, validateNewPassword } from "../lib/preferences";
import { saveUserSettings } from "./index";
import type { SettingsActionState } from "../types";

function revalidateSettings(): void {
  for (const path of ["/settings", "/", "/media", "/accounts", "/analytics", "/search"]) {
    revalidatePath(path);
  }
}

function checked(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "yes" || value === "true";
}

export async function saveSettingsAction(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  try {
    const user = await getCurrentUser();
    const displayName = String(formData.get("displayName") ?? "").trim();
    const timeZone = String(formData.get("timeZone") ?? "").trim();
    if (!displayName) return { ok: false, message: "Display name is required." };
    if (displayName.length > 80) return { ok: false, message: "Display name must be 80 characters or fewer." };
    if (!isValidTimeZone(timeZone)) return { ok: false, message: "Select a valid timezone." };

    await saveUserSettings(user.id, {
      displayName,
      timeZone,
      defaultPlatforms: normalizePlatforms(formData.getAll("defaultPlatforms")),
      autoStartAgent: checked(formData, "autoStartAgent"),
      notifyPublishSuccess: checked(formData, "notifyPublishSuccess"),
      notifyPublishFailure: checked(formData, "notifyPublishFailure"),
      notifyScheduleChanges: checked(formData, "notifyScheduleChanges"),
    });
    revalidateSettings();
    return { ok: true, message: "Settings saved to the database." };
  } catch {
    return { ok: false, message: "Could not save settings. Try again." };
  }
}

export async function changePasswordAction(_prev: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  try {
    const user = await getCurrentUser();
    const currentPassword = String(formData.get("currentPassword") ?? "");
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (!currentPassword) return { ok: false, message: "Enter your current password." };
    const validationError = validateNewPassword(newPassword, confirmPassword);
    if (validationError) return { ok: false, message: validationError };
    if (!(await verifyOwnerCredentials(user.email, currentPassword))) {
      return { ok: false, message: "Current password is incorrect." };
    }

    await prisma.ownerCredential.upsert({
      where: { userId: user.id },
      create: { userId: user.id, passwordHash: hashPassword(newPassword), algorithm: "scrypt" },
      update: { passwordHash: hashPassword(newPassword), algorithm: "scrypt" },
    });
    revalidateSettings();
    return { ok: true, message: "Password updated. The previous password is no longer accepted." };
  } catch {
    return { ok: false, message: "Could not update password. Try again." };
  }
}
