import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { locales, localeCookieName } from "@/i18n/config";

const schema = z.object({ locale: z.enum(locales) });

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported locale" }, { status: 400 });
  }

  // Locale is stored in a cookie only; there is no per-user locale column yet.
  const res = NextResponse.json({ ok: true, locale: parsed.data.locale });
  res.cookies.set(localeCookieName, parsed.data.locale, {
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  });
  return res;
}
