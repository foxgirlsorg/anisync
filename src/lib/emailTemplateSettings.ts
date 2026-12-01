import { prisma } from "@/lib/db";
import { locales, type Locale } from "@/i18n/config";
import { getSettings } from "@/lib/settings";
import { EMAIL_TEMPLATE_KINDS, type EmailTemplateKind, type TemplateOverride } from "@/lib/mailTemplates";

/**
 * Admin-edited email text, stored in AppSetting as `email_tpl_<kind>_<locale>_<subject|body>`.
 * A missing or blank row means the built-in text is used.
 */

export const EMAIL_TEMPLATE_SUBJECT_MAX = 200;
export const EMAIL_TEMPLATE_BODY_MAX = 5000;

const KEY_PREFIX = "email_tpl_";

export type TemplateField = "subject" | "body";

export type TemplateOverrides = Partial<Record<EmailTemplateKind, Partial<Record<Locale, TemplateOverride>>>>;

export function templateSettingKey(kind: EmailTemplateKind, locale: Locale, field: TemplateField): string {
  return `${KEY_PREFIX}${kind}_${locale}_${field}`;
}

/** Stored key back to its template. Built from the known kinds and locales, so unknown rows are ignored. */
const KEY_INDEX = buildKeyIndex();

function buildKeyIndex(): Map<string, { kind: EmailTemplateKind; locale: Locale; field: TemplateField }> {
  const index = new Map<string, { kind: EmailTemplateKind; locale: Locale; field: TemplateField }>();
  for (const kind of EMAIL_TEMPLATE_KINDS) {
    for (const locale of locales) {
      for (const field of ["subject", "body"] as const) {
        index.set(templateSettingKey(kind, locale, field), { kind, locale, field });
      }
    }
  }
  return index;
}

/** Trimmed text, or null when missing or blank. */
function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** Every stored override, grouped by kind and locale. Blank rows are left out. */
export async function getTemplateOverrides(): Promise<TemplateOverrides> {
  const rows = await prisma.appSetting.findMany({ where: { key: { startsWith: KEY_PREFIX } } });
  const overrides: TemplateOverrides = {};
  for (const row of rows) {
    const ref = KEY_INDEX.get(row.key);
    const value = nonEmpty(row.value);
    if (!ref || value === null) continue;
    const byKind = (overrides[ref.kind] ??= {});
    const entry = (byKind[ref.locale] ??= {});
    entry[ref.field] = value;
  }
  return overrides;
}

/** The stored override for one template and locale. Null fields mean the built-in text applies. */
export async function getTemplateOverride(kind: EmailTemplateKind, locale: Locale): Promise<TemplateOverride> {
  const subjectKey = templateSettingKey(kind, locale, "subject");
  const bodyKey = templateSettingKey(kind, locale, "body");
  const stored = await getSettings([subjectKey, bodyKey]);
  return { subject: nonEmpty(stored[subjectKey]), body: nonEmpty(stored[bodyKey]) };
}

function fieldWrite(key: string, value: string | null) {
  return value === null
    ? prisma.appSetting.deleteMany({ where: { key } })
    : prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/**
 * Saves both fields in one transaction. A blank field removes its row, so that field goes back to
 * the built-in text. Length limits are enforced by the API route before this is called.
 */
export async function setTemplateOverride(kind: EmailTemplateKind, locale: Locale, value: { subject: string; body: string }) {
  await prisma.$transaction([
    fieldWrite(templateSettingKey(kind, locale, "subject"), nonEmpty(value.subject)),
    fieldWrite(templateSettingKey(kind, locale, "body"), nonEmpty(value.body)),
  ]);
}

/** Removes both overrides, so the template uses the built-in text again. */
export async function resetTemplate(kind: EmailTemplateKind, locale: Locale) {
  await prisma.appSetting.deleteMany({
    where: { key: { in: [templateSettingKey(kind, locale, "subject"), templateSettingKey(kind, locale, "body")] } },
  });
}
