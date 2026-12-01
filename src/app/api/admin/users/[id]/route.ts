import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { AdminUserError, deleteAdminUser, setAdminUserRole, updateAdminUserEmail } from "@/lib/adminUsers";
import { emailSchema } from "@/lib/accountValidation";

const bodySchema = z
  .object({
    email: z.string().max(254).optional(),
    role: z.enum(["admin", "user"]).optional(),
  })
  .refine((v) => v.email !== undefined || v.role !== undefined, { message: "nothingToUpdate" });

type Params = { params: Promise<{ id: string }> };

function errorResponse(err: unknown) {
  if (err instanceof AdminUserError) {
    return NextResponse.json({ error: err.code }, { status: err.status });
  }
  return handleApiError(err);
}

/** Edits the email and/or the role (admin | user). Fields not sent are left alone. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    const { email, role } = parsed.data;

    if (email !== undefined) {
      // An empty value would clear the email, which a user needs to sign in with a password.
      if (email.trim() === "") return NextResponse.json({ error: "emailRequired" }, { status: 400 });
      const checked = emailSchema.safeParse(email);
      if (!checked.success) return NextResponse.json({ error: "invalidEmail" }, { status: 400 });
      try {
        await updateAdminUserEmail(id, checked.data);
      } catch (err) {
        return errorResponse(err);
      }
    }

    if (role !== undefined) {
      try {
        await setAdminUserRole(admin.id, id, role === "admin");
      } catch (err) {
        return errorResponse(err);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    await deleteAdminUser(admin.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
