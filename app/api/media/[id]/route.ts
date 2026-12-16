import "server-only";

import { NextResponse } from "next/server";
import { getSession } from "@/src/modules/auth/server/session";
import { getObjectBuffer } from "@/src/modules/media/server/storage";
import { prisma } from "@/src/shared/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { email: session.email.toLowerCase() }, select: { id: true } });
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const media = await prisma.mediaFile.findFirst({
    where: { id, ownerId: user.id },
    select: { url: true, mimeType: true, sizeBytes: true },
  });
  if (!media) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }

  const key = media.url.startsWith("s3://") ? media.url.slice("s3://".length) : null;
  if (!key) {
    return NextResponse.redirect(media.url);
  }

  try {
    const body = await getObjectBuffer(key);
    const download = new URL(request.url).searchParams.get("download") === "1";
    const ext = media.mimeType === "image/jpeg" ? ".jpg" : media.mimeType === "image/png" ? ".png" : media.mimeType === "image/webp" ? ".webp" : media.mimeType === "image/gif" ? ".gif" : media.mimeType === "video/mp4" ? ".mp4" : media.mimeType === "video/webm" ? ".webm" : media.mimeType === "video/quicktime" ? ".mov" : "";
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": media.mimeType,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "private, max-age=0, no-store",
        ...(download ? { "Content-Disposition": `attachment; filename="media-${id}${ext}"` } : {}),
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to read media." }, { status: 502 });
  }
}
