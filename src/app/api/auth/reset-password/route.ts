import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiError";
import { passwordSchema } from "@/lib/accountValidation";
import { consumeResetToken } from "@/lib/passwordReset";

const schema = z.object({
  token: z.string().min(1).max(200),
  password: passwordSchema,
});

export async function POST(req: NextRequest) {
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    const ok = await consumeResetToken(parsed.data.token, parsed.data.password);
    // Unknown, used and expired tokens get the same response.
    if (!ok) return NextResponse.json({ error: "invalidOrExpired" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
