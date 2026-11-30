import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clearSessionCookie, requireUser, verifyPassword } from "@/lib/auth";
import { checkDeleteUser } from "@/lib/adminUserGuards";
import { handleApiError } from "@/lib/apiError";
import { normalizeDisplayName, profileUpdateSchema } from "@/lib/accountValidation";

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const parsed = profileUpdateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    const { displayName, email } = parsed.data;

    const data: { displayName?: string; email?: string } = {};
    if (displayName !== undefined) data.displayName = normalizeDisplayName(displayName);

    if (email !== undefined && email !== user.email) {
      // Only reached for a real change; the same address is a no-op rather than a conflict.
      const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (taken && taken.id !== user.id) {
        return NextResponse.json({ error: "emailTaken" }, { status: 409 });
      }
      data.email = email;
    }

    let updated;
    try {
      updated = await prisma.user.update({
        where: { id: user.id },
        data,
        select: { id: true, email: true, displayName: true },
      });
    } catch (err) {
      // Two concurrent requests can both pass the check above; the unique index decides the winner.
      if ((err as { code?: string }).code === "P2002") {
        return NextResponse.json({ error: "emailTaken" }, { status: 409 });
      }
      throw err;
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    return handleApiError(err);
  }
}

/** Deletes the signed-in account and, through cascades, its connections, sync settings, runs and reset tokens. */
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = z.object({ password: z.string().max(200).optional() }).safeParse(await req.json().catch(() => ({})));
    if (!body.success) return NextResponse.json({ error: "invalidInput" }, { status: 400 });

    // Password accounts must confirm with their password; accounts without one are confirmed by the signed-in session.
    if (user.passwordHash) {
      if (!body.data.password || !(await verifyPassword(body.data.password, user.passwordHash))) {
        return NextResponse.json({ error: "wrongPassword" }, { status: 403 });
      }
    }

    const deleted = await prisma.$transaction(
      async (tx) => {
        const adminCount = await tx.user.count({ where: { isAdmin: true } });
        // The last administrator cannot leave, otherwise nobody could manage the instance.
        const guard = checkDeleteUser({ actorId: "", targetId: user.id, targetIsAdmin: user.isAdmin, adminCount });
        if (!guard.ok) return guard.code;
        await tx.user.delete({ where: { id: user.id } });
        return null;
      },
      { isolationLevel: "Serializable" },
    );
    if (deleted) return NextResponse.json({ error: deleted }, { status: 409 });

    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
