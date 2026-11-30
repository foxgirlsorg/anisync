import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { applyPlaceholders, hasPlaceholderValue, PLACEHOLDER_SPLIT } from "@/lib/emailPlaceholders";

/**
 * Email templates. Strings come from the "email" block of messages/*.json. The translator is built
 * directly from the imported JSON, so no request context is needed (these run from API routes and the worker).
 */

export type RenderedEmail = { subject: string; html: string; text: string };

/** Email kinds an admin can customise. The SMTP test email is a diagnostic and stays fixed. */
export const EMAIL_TEMPLATE_KINDS = ["passwordReset"] as const;
export type EmailTemplateKind = (typeof EMAIL_TEMPLATE_KINDS)[number];

/** Placeholders each kind accepts, in the order the editor lists them. */
export const EMAIL_PLACEHOLDERS: Record<EmailTemplateKind, readonly string[]> = {
  passwordReset: ["name", "link", "appName", "expiresIn"],
};

/** Placeholders a saved message must contain. Without {link} a reset email could not be used. */
export const EMAIL_REQUIRED_PLACEHOLDERS: Record<EmailTemplateKind, readonly string[]> = {
  passwordReset: ["link"],
};

/** Stored text for one template in one locale. Null or blank means the built-in text is used. */
export type TemplateOverride = { subject?: string | null; body?: string | null };

export const SAMPLE_RESET_LINK = "https://anisync.example/reset-password?token=sample-token";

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

/** Stored override text, trimmed, or null when blank. */
function usableText(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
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

/** Clickable link for a {link} placeholder. Both the href and the visible text are escaped. */
function linkHtml(url: string): string {
  const escaped = escapeHtml(url);
  return `<a href="${escaped}" target="_blank" style="color:${COLORS.accent};word-break:break-all;">${escaped}</a>`;
}

/** One line of message text. Literal text and values are escaped; only {link} becomes an anchor. Unknown tokens stay literal. */
function inlineHtml(line: string, values: Record<string, string>): string {
  return line
    .split(PLACEHOLDER_SPLIT)
    .map((part) => {
      const key = /^\{([A-Za-z][A-Za-z0-9]*)\}$/.exec(part)?.[1];
      if (key === undefined || !hasPlaceholderValue(values, key)) return escapeHtml(part);
      return key === "link" ? linkHtml(values[key]) : escapeHtml(values[key]);
    })
    .join("");
}

/**
 * Message text to HTML paragraphs. Blank lines separate paragraphs and single newlines become line
 * breaks. Placeholders are substituted after escaping the literal text, so values can never add markup.
 */
export function messageTextToHtml(template: string, values: Record<string, string>): string {
  return template
    .split(/\r?\n[ \t]*\r?\n/)
    .map((block) => block.trim())
    .filter((block) => block !== "")
    .map((block) => paragraph(block.split(/\r?\n/).map((line) => inlineHtml(line, values)).join("<br>")))
    .join("\n");
}

/** Built-in subject and message text, with placeholders left in place. The editor starts from these. */
const TEMPLATE_DEFAULTS: Record<EmailTemplateKind, { subject: (t: Translate) => string; body: (t: Translate) => string }> = {
  passwordReset: {
    subject: (t) => t("subject", { appName: "{appName}" }),
    body: (t) =>
      [
        t("greeting", { name: "{name}" }),
        t("intro", { appName: "{appName}" }),
        "{link}",
        t("expiry", { expiresIn: "{expiresIn}" }),
        t("ignore"),
      ].join("\n\n"),
  },
};

export function defaultTemplateText(kind: EmailTemplateKind, locale: Locale, field: "subject" | "body"): string {
  return TEMPLATE_DEFAULTS[kind][field](translatorFor(locale, `email.${kind}`));
}

/** Example values for the editor preview, in the given locale. Not a real account or link. */
export function sampleTemplateValues(locale: Locale): Record<string, string> {
  const t = translatorFor(locale, "email.passwordReset");
  return { name: "Ada", link: SAMPLE_RESET_LINK, appName: DEFAULT_APP_NAME, expiresIn: t("expiresIn") };
}

export function renderPasswordResetEmail(input: {
  locale: string | null | undefined;
  url: string;
  name?: string | null;
  appName?: string;
  /** Admin-edited subject and message. Blank fields fall back to the built-in text. */
  override?: TemplateOverride | null;
}): RenderedEmail {
  const locale = resolveEmailLocale(input.locale);
  const t = translatorFor(locale, "email.passwordReset");
  const appName = input.appName?.trim() || DEFAULT_APP_NAME;
  const name = input.name?.trim() ?? "";
  const values = { appName, name, link: input.url, expiresIn: t("expiresIn") };

  const customSubject = usableText(input.override?.subject);
  const customBody = usableText(input.override?.body);
  const preheader = t("preheader");
  const footer = t("footer", { appName });
  const defaultSubject = singleLine(t("subject", { appName }));
  const subject = customSubject === null ? defaultSubject : singleLine(applyPlaceholders(customSubject, values));

  if (customBody !== null) {
    const html = layout({
      lang: locale,
      title: subject,
      preheader,
      appName,
      body: messageTextToHtml(customBody, values),
      footer: escapeHtml(footer),
    });
    const text = [applyPlaceholders(customBody, values), footer].join("\n\n");
    return { subject, html, text };
  }

  const greeting = name ? t("greeting", { name }) : t("greetingAnonymous");
  const intro = t("intro", { appName });
  const buttonLabel = t("button");
  const fallback = t("fallback");
  const expiry = t("expiry", { expiresIn: values.expiresIn });
  const ignore = t("ignore");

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
