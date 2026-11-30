import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { passwordSchema } from "@/lib/accountValidation";

const schema = z.object({
  email: z.string().email(),
  password: passwordSchema,
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.parse(await req.json());
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return NextResponse.json({ error: "An account with that email already exists" }, { status: 409 });
    }

    const passwordHash = await hashPassword(body.password);
    // Count and create in one serializable transaction so two concurrent first registrations can't both become admin.
    const user = await prisma.$transaction(
      async (tx) => {
        const isFirstUser = (await tx.user.count()) === 0;
        const created = await tx.user.create({
          data: { email: body.email, passwordHash, isAdmin: isFirstUser },
        });
        await tx.syncConfig.create({ data: { userId: created.id } });
        return created;
      },
      { isolationLevel: "Serializable" }
    );

    await setSessionCookie(user.id);
    return NextResponse.json({ id: user.id, email: user.email, isAdmin: user.isAdmin });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
