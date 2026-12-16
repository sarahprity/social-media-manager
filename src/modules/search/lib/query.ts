import type { PrismaClient, Prisma } from "@/prisma/generated/client";
import { getPlatformLabel } from "@/src/modules/social-accounts/platforms";
import type { Platform } from "@/src/modules/social-accounts/types";

export type GlobalSearchResult = {
  id: string;
  group: "Posts" | "Media" | "Social accounts";
  title: string;
  subtitle: string;
  href: string;
  meta: string;
};

const PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];
const MEDIA_KINDS = ["image", "video", "document"] as const;

function summary(value: string, length = 64) {
  const trimmed = value.trim();
  return trimmed.length > length ? `${trimmed.slice(0, length)}...` : trimmed;
}

export async function searchGlobalForUser(prisma: PrismaClient, userId: string, query: string, limitPerGroup = 8): Promise<GlobalSearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  const lower = q.toLowerCase();
  const matchedPlatforms = PLATFORMS.filter((p) => p.includes(lower) || getPlatformLabel(p).toLowerCase().includes(lower));
  const matchedKinds = MEDIA_KINDS.filter((k) => k.includes(lower));

  const postWhere: Prisma.PostWhereInput = {
    authorId: userId,
    OR: [{ id: contains }, { title: contains }, { content: contains }],
  };
  const mediaWhere: Prisma.MediaFileWhereInput = {
    ownerId: userId,
    OR: [
      { id: contains },
      { mimeType: contains },
      { url: contains },
      { kind: { in: matchedKinds } },
      { post: { title: contains } },
      { post: { content: contains } },
    ],
  };
  const accountWhere: Prisma.SocialAccountWhereInput = {
    userId,
    OR: [
      { id: contains },
      { displayName: contains },
      { handle: contains },
      { platform: { in: matchedPlatforms } },
    ],
  };

  const [posts, media, accounts] = await Promise.all([
    prisma.post.findMany({ where: postWhere, orderBy: { createdAt: "desc" }, take: limitPerGroup, select: { id: true, title: true, content: true, status: true, targetPlatforms: true } }),
    prisma.mediaFile.findMany({ where: mediaWhere, orderBy: { createdAt: "desc" }, take: limitPerGroup, select: { id: true, kind: true, mimeType: true, post: { select: { title: true, content: true } } } }),
    prisma.socialAccount.findMany({ where: accountWhere, orderBy: { createdAt: "desc" }, take: limitPerGroup, select: { id: true, platform: true, displayName: true, handle: true, status: true } }),
  ]);

  return [
    ...posts.map((p) => ({
      id: `post-${p.id}`,
      group: "Posts" as const,
      title: p.title?.trim() || summary(p.content) || "Untitled post",
      subtitle: p.targetPlatforms.map((x) => getPlatformLabel(x as Platform)).join(", ") || "No channels",
      href: `/?post=${encodeURIComponent(p.id)}#post-${p.id}`,
      meta: p.status,
    })),
    ...media.map((m) => ({
      id: `media-${m.id}`,
      group: "Media" as const,
      title: m.post?.title?.trim() || (m.post?.content ? summary(m.post.content) : `${String(m.kind).toLowerCase()} file`),
      subtitle: m.mimeType,
      href: `/media?media=${encodeURIComponent(m.id)}#media-${m.id}`,
      meta: String(m.kind).toLowerCase(),
    })),
    ...accounts.map((a) => ({
      id: `account-${a.id}`,
      group: "Social accounts" as const,
      title: a.displayName,
      subtitle: `@${a.handle}  ${getPlatformLabel(a.platform)}`,
      href: `/accounts?account=${encodeURIComponent(a.id)}#account-${a.id}`,
      meta: a.status,
    })),
  ];
}
