import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";

/**
 * Email templates. Strings come from the "email" block of messages/*.json. The translator is built
 * directly from the imported JSON, so no request context is needed (these run from API routes and the worker).
 */

export type RenderedEmail = { subject: string; html: string; text: string };

const MESSAGES: Record<Locale, { email: Record<string, unknown> }> = { en, ru };

const DEFAULT_APP_NAME = "AniSync";

/** Unknown or missing locales fall back to the default locale. */
export function resolveEmailLocale(locale: string | null | undefined): Locale {
  return isLocale(locale) ? locale : defaultLocale;
}

/** Escapes text for HTML element content and quoted attributes. Every interpolated value goes through this. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

/** Subjects are single header lines. Strips line breaks so a value can never inject headers. */
function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

type Translate = (key: string, values?: Record<string, string>) => string;

/**
 * next-intl types keys against a global message schema this app does not declare, so the generic
 * signature is loosened here. The keys are covered by the template unit tests instead.
 */
function translatorFor(locale: Locale, namespace: string): Translate {
  const create = createTranslator as unknown as (config: { locale: Locale; messages: unknown; namespace: string }) => Translate;
  return create({ locale, messages: MESSAGES[locale], namespace });
}

const COLORS = {
  page: "#161616",
  card: "#1f1f1f",
  accent: "#de6161",
  text: "#ffffff",
  muted: "#a3a3a3",
  divider: "#2e2e2e",
} as const;

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Shared responsive shell: a centred 560px card, collapsing to full width with tighter padding on phones. */
function layout(opts: { lang: Locale; title: string; preheader: string; appName: string; body: string; footer: string }): string {
  return `<!DOCTYPE html>
<html lang="${opts.lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(opts.title)}</title>
<style>
  @media only screen and (max-width: 600px) {
    .container { width: 100% !important; }
    .card { padding: 28px 20px !important; }
    .button a { display: block !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${COLORS.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COLORS.page};">${escapeHtml(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.page}" style="background-color:${COLORS.page};">
  <tr>
    <td align="center" style="padding:32px 12px;">
      <table role="presentation" class="container" width="560" cellpadding="0" cellspacing="0" border="0" style="width:560px;max-width:560px;">
        <tr>
          <td style="padding:0 4px 20px 4px;font-family:${FONT};font-size:20px;font-weight:700;color:${COLORS.accent};">${escapeHtml(opts.appName)}</td>
        </tr>
        <tr>
          <td class="card" bgcolor="${COLORS.card}" style="background-color:${COLORS.card};border-radius:12px;padding:36px 32px;font-family:${FONT};color:${COLORS.text};">
            ${opts.body}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 4px 0 4px;font-family:${FONT};font-size:12px;line-height:18px;color:${COLORS.muted};">
            ${opts.footer}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function paragraph(text: string, extra = ""): string {
  return `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:16px;line-height:24px;color:${COLORS.text};${extra}">${text}</p>`;
}

function button(label: string, url: string): string {
  const href = escapeHtml(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;">
              <tr>
                <td class="button" align="center" bgcolor="${COLORS.accent}" style="border-radius:8px;background-color:${COLORS.accent};">
                  <a href="${href}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:700;color:${COLORS.text};text-decoration:none;border-radius:8px;background-color:${COLORS.accent};">${escapeHtml(label)}</a>
                </td>
              </tr>
            </table>`;
}

function fallbackLink(label: string, url: string): string {
  const escaped = escapeHtml(url);
  return `<p style="margin:0 0 20px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${COLORS.muted};">${escapeHtml(label)}<br>
              <a href="${escaped}" target="_blank" style="color:${COLORS.accent};word-break:break-all;">${escaped}</a></p>`;
}

function divider(): string {
  return `<hr style="border:0;border-top:1px solid ${COLORS.divider};margin:24px 0;">`;
}

function small(text: string): string {
  return `<p style="margin:0;font-family:${FONT};font-size:13px;line-height:20px;color:${COLORS.muted};">${text}</p>`;
}

export function renderPasswordResetEmail(input: {
  locale: string | null | undefined;
  url: string;
  name?: string | null;
  appName?: string;
}): RenderedEmail {
  const locale = resolveEmailLocale(input.locale);
  const t = translatorFor(locale, "email.passwordReset");
  const appName = input.appName?.trim() || DEFAULT_APP_NAME;
  const name = input.name?.trim() ?? "";
  const values = { appName };

  const greeting = name ? t("greeting", { name }) : t("greetingAnonymous");
  const subject = singleLine(t("subject", values));
  const preheader = t("preheader");
  const intro = t("intro", values);
  const buttonLabel = t("button");
  const fallback = t("fallback");
  const expiry = t("expiry");
  const ignore = t("ignore");
  const footer = t("footer", values);

  const body = [
    paragraph(escapeHtml(greeting), "font-weight:600;"),
    paragraph(escapeHtml(intro)),
    button(buttonLabel, input.url),
    fallbackLink(fallback, input.url),
    paragraph(escapeHtml(expiry), `color:${COLORS.muted};`),
    divider(),
    small(escapeHtml(ignore)),
  ].join("\n");

  const html = layout({
    lang: locale,
    title: subject,
    preheader,
    appName,
    body,
    footer: escapeHtml(footer),
  });

  const text = [greeting, intro, `${buttonLabel}: ${input.url}`, fallback, input.url, expiry, ignore, "", footer].join("\n\n");

  return { subject, html, text };
}

export function renderTestEmail(input: { locale: string | null | undefined; appName?: string }): RenderedEmail {
  const locale = resolveEmailLocale(input.locale);
  const t = translatorFor(locale, "email.test");
  const appName = input.appName?.trim() || DEFAULT_APP_NAME;
  const values = { appName };

  const subject = singleLine(t("subject", values));
  const heading = t("heading");
  const bodyText = t("body", values);
  const footer = t("footer", values);

  const body = [
    `<h1 style="margin:0 0 16px 0;font-family:${FONT};font-size:22px;line-height:28px;font-weight:700;color:${COLORS.text};">${escapeHtml(heading)}</h1>`,
    paragraph(escapeHtml(bodyText)),
  ].join("\n");

  const html = layout({
    lang: locale,
    title: subject,
    preheader: t("preheader"),
    appName,
    body,
    footer: escapeHtml(footer),
  });

  const text = [heading, bodyText, "", footer].join("\n\n");

  return { subject, html, text };
}
