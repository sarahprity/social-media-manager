import { NextResponse } from "next/server";
import { getSession } from "@/src/modules/auth/server/session";
import { getNotificationsForCurrentUser } from "@/src/modules/notifications/server";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getNotificationsForCurrentUser();
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
