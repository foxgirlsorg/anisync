import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, requireUser, setSessionCookie, verifyPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { passwordChangeSchema } from "@/lib/accountValidation";

/**
 * Sets a password when the account has none (provider-only), or changes it when it does.
 * Which case applies is decided from the stored hash, never from the request.
 */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser();
    const currentHash = user.passwordHash;
    const parsed = passwordChangeSchema(currentHash !== null).safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }

    // A password only signs someone in together with an email, so set the email first.
    if (currentHash === null && !user.email) {
      return NextResponse.json({ error: "emailRequired" }, { status: 400 });
    }

    if (currentHash !== null) {
      const ok = await verifyPassword(parsed.data.currentPassword ?? "", currentHash);
      if (!ok) {
        return NextResponse.json({ error: "currentPasswordIncorrect" }, { status: 400 });
      }
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    const passwordChangedAt = new Date();
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash, passwordChangedAt } });
    // Every other session of this account is now revoked. Re-issue this one so the caller stays signed in.
    await setSessionCookie(user.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    return handleApiError(err);
  }
}
