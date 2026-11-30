import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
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
