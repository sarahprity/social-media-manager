import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/shared/db";
import { hashPassword, verifyPasswordHash } from "../src/modules/settings/lib/password";
import { isValidTimeZone, normalizePlatforms, notificationEnabled, validateNewPassword } from "../src/modules/settings/lib/preferences";

async function main() {
  const password = "settings-verification-password";
  const hash = hashPassword(password);
  assert.ok(verifyPasswordHash(password, hash));
  assert.ok(!verifyPasswordHash("wrong-password", hash));
  assert.notEqual(hash, hashPassword(password));

  assert.ok(isValidTimeZone("Asia/Dhaka"));
  assert.ok(!isValidTimeZone("Not/AZone"));
  assert.deepEqual(normalizePlatforms(["facebook", "invalid", "facebook"]), ["facebook"]);
  assert.equal(validateNewPassword("short", "short"), "Use at least 12 characters.");
  assert.equal(validateNewPassword("long-enough-password", "different"), "Passwords do not match.");
  assert.equal(validateNewPassword("long-enough-password", "long-enough-password"), null);

  const preferences = { notifyPublishSuccess: false, notifyPublishFailure: true, notifyScheduleChanges: true };
  assert.equal(notificationEnabled(preferences, "published"), false);
  assert.equal(notificationEnabled(preferences, "publish_failed"), true);
  assert.equal(notificationEnabled(preferences, "scheduled"), true);
  assert.equal(notificationEnabled(null, "published"), true);

  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  assert.ok(user, "No database user available for read-only verification.");
  const settings = await prisma.userSettings.findUnique({ where: { userId: user.id } });
  if (settings) {
    assert.ok(isValidTimeZone(settings.timeZone));
    assert.equal(settings.requireConfirmation, true);
    assert.equal(typeof settings.autoStartAgent, "boolean");
  }
  const [settingsCount, credentialCount] = await Promise.all([
    prisma.userSettings.count(),
    prisma.ownerCredential.count(),
  ]);
  assert.equal(settingsCount, settings ? 1 : 0);
  assert.ok(credentialCount >= 0);

  console.log("settings tests passed (read-only database checks plus pure verification)");
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
