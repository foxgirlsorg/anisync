import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { createPasswordResetToken, buildResetUrl } from "@/lib/passwordReset";

/**
 * Creates a one-time password reset link for a user and returns it to the admin once.
 * The raw token is never stored, so it cannot be shown again later.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true } });
    if (!user) return NextResponse.json({ error: "notFound" }, { status: 404 });
    // A password only signs someone in together with an email, so a reset link is useless without one.
    if (!user.email) return NextResponse.json({ error: "emailRequired" }, { status: 400 });

    const { token, expiresAt } = await createPasswordResetToken(user.id);
    return NextResponse.json({ url: buildResetUrl(token), expiresAt: expiresAt.toISOString() });
  } catch (err) {
    return handleApiError(err);
  }
}
