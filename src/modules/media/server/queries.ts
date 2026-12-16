import "server-only";

import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";

export type MediaLibraryItem = {
  id: string;
  kind: "image" | "video" | "document";
  url: string; // app URL
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  postId: string | null;
  postTitle: string | null;
};

export async function getMediaLibraryItems(): Promise<MediaLibraryItem[]> {
  const user = await getCurrentUser();
  const items = await prisma.mediaFile.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "desc" },
    include: { post: { select: { id: true, title: true, content: true } } },
  });
  return items.map((m) => ({
    id: m.id,
    kind: m.kind as MediaLibraryItem["kind"],
    url: `/api/media/${m.id}`,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    createdAt: m.createdAt,
    postId: m.postId,
    postTitle: m.post?.title?.trim() || (m.post?.content ? m.post.content.slice(0, 50) : null),
  }));
}
