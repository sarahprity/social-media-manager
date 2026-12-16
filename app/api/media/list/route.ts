import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "@/src/modules/auth/server/session";
import { prisma } from "@/src/shared/db";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { email: session.email.toLowerCase() }, select: { id: true } });
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  const items = await prisma.mediaFile.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { post: { select: { title: true, content: true } } },
  });
  return NextResponse.json({
    ok: true,
    items: items.map((m) => ({
      id: m.id,
      kind: m.kind,
      url: `/api/media/${m.id}`,
      mimeType: m.mimeType,
      sizeBytes: m.sizeBytes,
      createdAt: m.createdAt,
      postId: m.postId,
      postTitle: m.post?.title?.trim() || (m.post?.content ? m.post.content.slice(0, 50) : null),
    })),
  });
}
