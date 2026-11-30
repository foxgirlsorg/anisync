import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { emailSchema } from "@/lib/accountValidation";
import { MailError, isMailConfigured, sendMail } from "@/lib/mail";
import { renderTestEmail } from "@/lib/mailTemplates";

const schema = z.object({
  to: z.string().optional(),
});

/**
 * Sends a test email with the saved SMTP settings. The recipient defaults to the admin's own email.
 * Errors come back as a short code (the UI translates it); no credentials are ever included.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalidRecipient" }, { status: 400 });

    const requested = parsed.data.to?.trim() ?? "";
    const target = requested || admin.email || "";
    if (!target) return NextResponse.json({ error: "recipientRequired" }, { status: 400 });
    const address = emailSchema.safeParse(target);
    if (!address.success) return NextResponse.json({ error: "invalidRecipient" }, { status: 400 });

    if (!(await isMailConfigured())) return NextResponse.json({ error: "notConfigured" }, { status: 400 });

    const email = renderTestEmail({ locale: admin.locale });
    try {
      await sendMail({ to: address.data, ...email });
    } catch (err) {
      if (err instanceof MailError) {
        return NextResponse.json({ error: err.code, message: err.message }, { status: err.code === "notConfigured" ? 400 : 502 });
      }
      throw err;
    }
    return NextResponse.json({ ok: true, to: address.data });
  } catch (err) {
    return handleApiError(err);
  }
}
