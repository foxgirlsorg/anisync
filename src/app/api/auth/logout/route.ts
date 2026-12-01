import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearSessionCookie } from "@/lib/auth";
import { SILENT_TRIED_COOKIE, SILENT_TRIED_MAX_AGE } from "@/lib/constants";

export async function POST() {
  await clearSessionCookie();
  // Without this, the login page would silently sign the user straight back in through Logto.
  const store = await cookies();
  store.set(SILENT_TRIED_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SILENT_TRIED_MAX_AGE,
  });
  return NextResponse.json({ ok: true });
}
