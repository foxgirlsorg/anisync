import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { locales, localeCookieName } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const schema = z.object({ locale: z.enum(locales) });

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Unsupported locale" }, { status: 400 });
  }

  // The cookie drives the current browser; a signed-in user also keeps the choice on their account.
  const user = await getCurrentUser();
  if (user) {
    await prisma.user.update({ where: { id: user.id }, data: { locale: parsed.data.locale } });
  }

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
