import "server-only";

import { NextResponse } from "next/server";
import { getSession } from "@/src/modules/auth/server/session";
import { getMediaConfigStatus, uploadMediaFile } from "@/src/modules/media/server/upload";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...getMediaConfigStatus() });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ ok: false, error: "No file provided." }, { status: 400 });
  }

  const result = await uploadMediaFile(file);
  if (!result.ok) {
    const status = result.error.includes("not configured") ? 503 : 400;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(result);
}
