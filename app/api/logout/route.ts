import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/src/modules/auth/server/session";

export async function POST(request: Request) {
  await clearSessionCookie();
  return NextResponse.redirect(new URL("/login", request.url));
}
