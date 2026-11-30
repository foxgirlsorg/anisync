import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { appUrl, getSettings, isHttpsUrl, setSettings } from "@/lib/settings";
import { logtoRedirectUri } from "@/lib/logto";
import { isSmtpConfigured, refineSmtpSettings, smtpSettingsShape } from "@/lib/smtpSettings";
import { normalizeLogtoEndpoint } from "@/lib/logtoCore";
import { SETTINGS_KEYS } from "@/lib/constants";
import { handleApiError } from "@/lib/apiError";
import { locales } from "@/i18n/config";

const KEYS = Object.values(SETTINGS_KEYS);
// The SMTP password and Logto app secret are never part of the settings payload; they are reported as *Set flags.
const RESPONSE_KEYS = KEYS.filter((k) => k !== SETTINGS_KEYS.SMTP_PASSWORD && k !== SETTINGS_KEYS.LOGTO_APP_SECRET);

export async function GET() {
  try {
    await requireAdmin();
    const settings = await getSettings(KEYS);
    // Never echo secrets back to the client; report presence only.
    const redacted = Object.fromEntries(
      RESPONSE_KEYS.map((k) => [
        k,
        k.endsWith("_secret") ? (settings[k] ? "" : null) : settings[k],
      ])
    );
    return NextResponse.json({
      settings: {
        ...redacted,
        // Enabled unless explicitly "false"; base is '' when unset (the default is applied server-side).
        aniliberty_enabled: settings[SETTINGS_KEYS.ANILIBERTY_ENABLED] !== "false",
        aniliberty_api_base: settings[SETTINGS_KEYS.ANILIBERTY_API_BASE] ?? "",
        logto_enabled: settings[SETTINGS_KEYS.LOGTO_ENABLED] === "true",
        logto_silent_login: settings[SETTINGS_KEYS.LOGTO_SILENT_LOGIN] !== "false",
        logto_show_button: settings[SETTINGS_KEYS.LOGTO_SHOW_BUTTON] !== "false",
        logto_allow_register: settings[SETTINGS_KEYS.LOGTO_ALLOW_REGISTER] !== "false",
        logto_trust_email: settings[SETTINGS_KEYS.LOGTO_TRUST_EMAIL] === "true",
      },
      configured: {
        mal: Boolean(settings[SETTINGS_KEYS.MAL_CLIENT_ID] && settings[SETTINGS_KEYS.MAL_CLIENT_SECRET]),
        anilist: Boolean(settings[SETTINGS_KEYS.ANILIST_CLIENT_ID] && settings[SETTINGS_KEYS.ANILIST_CLIENT_SECRET]),
        shikimori: Boolean(settings[SETTINGS_KEYS.SHIKIMORI_CLIENT_ID] && settings[SETTINGS_KEYS.SHIKIMORI_CLIENT_SECRET]),
        smtp: isSmtpConfigured(settings),
        logto: Boolean(
          settings[SETTINGS_KEYS.LOGTO_ENDPOINT] &&
            settings[SETTINGS_KEYS.LOGTO_APP_ID] &&
            settings[SETTINGS_KEYS.LOGTO_APP_SECRET]
        ),
      },
      smtpPasswordSet: Boolean(settings[SETTINGS_KEYS.SMTP_PASSWORD]),
      logtoSecretSet: Boolean(settings[SETTINGS_KEYS.LOGTO_APP_SECRET]),
      logtoRedirectUri: logtoRedirectUri(appUrl()),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const schema = z.object({
  mal_client_id: z.string().optional(),
  mal_client_secret: z.string().optional(),
  anilist_client_id: z.string().optional(),
  anilist_client_secret: z.string().optional(),
  shikimori_client_id: z.string().optional(),
  shikimori_client_secret: z.string().optional(),
  shikimori_app_name: z.string().optional(),
  default_locale: z.enum(locales).optional(),
  auto_detect_locale: z.boolean().optional(),
  aniliberty_enabled: z.boolean().optional(),
  logto_enabled: z.boolean().optional(),
  logto_endpoint: z
    .string()
    .trim()
    .refine((v) => v === "" || normalizeLogtoEndpoint(v) !== null, {
      message: "Logto endpoint must be an https URL, for example https://your-tenant.logto.app",
    })
    .optional(),
  logto_app_id: z.string().trim().optional(),
  logto_app_secret: z.string().optional(),
  logto_silent_login: z.boolean().optional(),
  logto_show_button: z.boolean().optional(),
  logto_allow_register: z.boolean().optional(),
  logto_trust_email: z.boolean().optional(),
  aniliberty_api_base: z
    .string()
    .trim()
    .refine((v) => v === "" || isHttpsUrl(v), { message: "AniLiberty API base must be an https URL" })
    .optional(),
  ...smtpSettingsShape,
}).superRefine((v, ctx) => refineSmtpSettings(v, ctx));

export async function PUT(req: NextRequest) {
  try {
    await requireAdmin();
    const {
      default_locale,
      auto_detect_locale,
      aniliberty_enabled,
      aniliberty_api_base,
      smtp_host,
      smtp_port,
      smtp_secure,
      smtp_user,
      smtp_password,
      smtp_from,
      logto_enabled,
      logto_endpoint,
      logto_app_id,
      logto_app_secret,
      logto_silent_login,
      logto_show_button,
      logto_allow_register,
      logto_trust_email,
      ...body
    } = schema.parse(await req.json());
    const values = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== "")) as Record<
      string,
      string
    >;
    if (default_locale !== undefined) values[SETTINGS_KEYS.DEFAULT_LOCALE] = default_locale;
    if (auto_detect_locale !== undefined) values[SETTINGS_KEYS.AUTO_DETECT_LOCALE] = String(auto_detect_locale);
    if (aniliberty_enabled !== undefined) values[SETTINGS_KEYS.ANILIBERTY_ENABLED] = String(aniliberty_enabled);
    // Empty clears the override (getAnilibertyConfig falls back to the default base).
    if (aniliberty_api_base !== undefined) values[SETTINGS_KEYS.ANILIBERTY_API_BASE] = aniliberty_api_base;
    // SMTP fields may be cleared (host "" turns mail off). An empty password keeps the stored one.
    if (smtp_host !== undefined) values[SETTINGS_KEYS.SMTP_HOST] = smtp_host;
    if (smtp_port !== undefined) values[SETTINGS_KEYS.SMTP_PORT] = smtp_port;
    if (smtp_secure !== undefined) values[SETTINGS_KEYS.SMTP_SECURE] = smtp_secure;
    if (smtp_user !== undefined) values[SETTINGS_KEYS.SMTP_USER] = smtp_user;
    if (smtp_from !== undefined) values[SETTINGS_KEYS.SMTP_FROM] = smtp_from;
    if (smtp_password) values[SETTINGS_KEYS.SMTP_PASSWORD] = smtp_password;
    // Logto: booleans are always written; an empty secret keeps the stored one.
    if (logto_enabled !== undefined) values[SETTINGS_KEYS.LOGTO_ENABLED] = String(logto_enabled);
    if (logto_silent_login !== undefined) values[SETTINGS_KEYS.LOGTO_SILENT_LOGIN] = String(logto_silent_login);
    if (logto_show_button !== undefined) values[SETTINGS_KEYS.LOGTO_SHOW_BUTTON] = String(logto_show_button);
    if (logto_allow_register !== undefined) values[SETTINGS_KEYS.LOGTO_ALLOW_REGISTER] = String(logto_allow_register);
    if (logto_trust_email !== undefined) values[SETTINGS_KEYS.LOGTO_TRUST_EMAIL] = String(logto_trust_email);
    if (logto_endpoint) values[SETTINGS_KEYS.LOGTO_ENDPOINT] = normalizeLogtoEndpoint(logto_endpoint) ?? logto_endpoint;
    if (logto_app_id) values[SETTINGS_KEYS.LOGTO_APP_ID] = logto_app_id;
    if (logto_app_secret) values[SETTINGS_KEYS.LOGTO_APP_SECRET] = logto_app_secret;
    if (Object.keys(values).length > 0) await setSettings(values);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    return handleApiError(err);
  }
}
