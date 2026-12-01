import { prisma } from "@/lib/db";
import { isLocale, type Locale, defaultLocale } from "@/i18n/config";
import { getSetting } from "@/lib/settings";
import { SETTINGS_KEYS } from "@/lib/constants";
import { isMailConfigured, sendMail } from "@/lib/mail";
import { renderPasswordResetEmail } from "@/lib/mailTemplates";
import { getTemplateOverride } from "@/lib/emailTemplateSettings";
import { buildResetUrl, createPasswordResetToken } from "@/lib/passwordReset";

/**
 * Language for a reset email: the user's saved locale, then the admin default, then "en".
 * Pure so the fallback order is unit-tested.
 */
export function resolveResetEmailLocale(userLocale: unknown, adminDefault: unknown): Locale {
  if (isLocale(userLocale)) return userLocale;
  if (isLocale(adminDefault)) return adminDefault;
  return defaultLocale;
}

/** Greeting name: the display name when set, otherwise the email address. */
export function resetEmailName(displayName: string | null | undefined, email: string): string {
  const trimmed = displayName?.trim();
  return trimmed ? trimmed : email;
}

/**
 * Creates a reset token and emails the link, if mail is configured and the account exists with an
 * email. Does nothing otherwise, and the caller never learns which case applied. Throws on mail
 * failure, so the caller decides how to log it.
 */
export async function sendPasswordResetForEmail(email: string): Promise<void> {
  if (!(await isMailConfigured())) return;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, displayName: true, locale: true },
  });
  if (!user?.email) return;

  const adminDefault = await getSetting(SETTINGS_KEYS.DEFAULT_LOCALE);
  const { token } = await createPasswordResetToken(user.id);
  const locale = resolveResetEmailLocale(user.locale, adminDefault);
  const override = await getTemplateOverride("passwordReset", locale);
  const rendered = renderPasswordResetEmail({
    locale,
    url: buildResetUrl(token),
    name: resetEmailName(user.displayName, user.email),
    override,
  });
  await sendMail({ to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });
}
