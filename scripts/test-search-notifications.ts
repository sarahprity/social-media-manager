import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/shared/db";
import { searchGlobalForUser } from "../src/modules/search/lib/query";

async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  assert.ok(user, "No database user available for read-only verification.");

  const empty = await searchGlobalForUser(prisma, user.id, "   ");
  assert.equal(empty.length, 0);

  const post = await prisma.post.findFirst({ where: { authorId: user.id }, orderBy: { createdAt: "desc" } });
  if (post) {
    const results = await searchGlobalForUser(prisma, user.id, post.id);
    assert.ok(results.some((r) => r.group === "Posts" && r.href.includes(post.id)), "Post search did not return the real post.");
  }

  const media = await prisma.mediaFile.findFirst({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" } });
  if (media) {
    const results = await searchGlobalForUser(prisma, user.id, media.id);
    assert.ok(results.some((r) => r.group === "Media" && r.href.includes(media.id)), "Media search did not return the real media file.");
  }

  const account = await prisma.socialAccount.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  if (account) {
    const results = await searchGlobalForUser(prisma, user.id, account.id);
    assert.ok(results.some((r) => r.group === "Social accounts" && r.href.includes(account.id)), "Account search did not return the real social account.");
  }

  const [dbCount, dbUnread, items] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id } }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  assert.equal(items.length, Math.min(dbCount, 100));
  assert.equal(items.filter((n) => !n.readAt).length, Math.min(dbUnread, 100));
  assert.ok(items.every((n) => typeof n.title === "string" && typeof n.message === "string"));

  console.log("search and notifications tests passed (read-only, real database records)");
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
