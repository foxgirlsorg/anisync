import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { locales } from "@/i18n/config";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import {
  EMAIL_TEMPLATE_BODY_MAX,
  EMAIL_TEMPLATE_SUBJECT_MAX,
  getTemplateOverrides,
  resetTemplate,
  setTemplateOverride,
} from "@/lib/emailTemplateSettings";
import {
  defaultTemplateText,
  EMAIL_PLACEHOLDERS,
  EMAIL_REQUIRED_PLACEHOLDERS,
  EMAIL_TEMPLATE_KINDS,
  sampleTemplateValues,
} from "@/lib/mailTemplates";

const kindSchema = z.enum(EMAIL_TEMPLATE_KINDS);
const localeSchema = z.enum(locales);

const saveSchema = z.object({
  kind: kindSchema,
  locale: localeSchema,
  subject: z.string().trim().max(EMAIL_TEMPLATE_SUBJECT_MAX),
  body: z.string().trim().max(EMAIL_TEMPLATE_BODY_MAX),
});

const resetSchema = z.object({
  kind: kindSchema,
  locale: localeSchema,
});

/** Defaults, saved overrides, placeholders and sample values for every editable template. */
export async function GET() {
  try {
    await requireAdmin();
    const overrides = await getTemplateOverrides();
    const templates = EMAIL_TEMPLATE_KINDS.map((kind) => ({
      kind,
      placeholders: EMAIL_PLACEHOLDERS[kind],
      requiredPlaceholders: EMAIL_REQUIRED_PLACEHOLDERS[kind],
      locales: locales.map((locale) => {
        const saved = overrides[kind]?.[locale];
        return {
          locale,
          defaults: {
            subject: defaultTemplateText(kind, locale, "subject"),
            body: defaultTemplateText(kind, locale, "body"),
          },
          overrides: { subject: saved?.subject ?? null, body: saved?.body ?? null },
          samples: sampleTemplateValues(locale),
        };
      }),
    }));
    return NextResponse.json({
      templates,
      limits: { subject: EMAIL_TEMPLATE_SUBJECT_MAX, body: EMAIL_TEMPLATE_BODY_MAX },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Saves one template in one locale. Blank subject or body means that part uses the built-in text. */
export async function PUT(req: NextRequest) {
  try {
    await requireAdmin();
    const parsed = saveSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0];
      const tooLong = issue?.code === "too_big";
      const error = tooLong && field === "subject" ? "subjectTooLong" : tooLong && field === "body" ? "bodyTooLong" : "invalid";
      return NextResponse.json({ error }, { status: 400 });
    }

    const { kind, locale, subject, body } = parsed.data;
    const required = EMAIL_REQUIRED_PLACEHOLDERS[kind];
    if (body !== "" && !required.every((key) => body.includes(`{${key}}`))) {
      return NextResponse.json({ error: "linkRequired" }, { status: 400 });
    }

    await setTemplateOverride(kind, locale, { subject, body });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Reverts one template in one locale to the built-in text. Query: ?kind=...&locale=... */
export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin();
    const parsed = resetSchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
    if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
    await resetTemplate(parsed.data.kind, parsed.data.locale);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
