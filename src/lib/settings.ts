import { prisma } from "@/lib/db";
import { OAUTH_LOGIN_SERVICES, SERVICES, ServiceId, SETTINGS_KEYS } from "@/lib/constants";
import { type SmtpConfig, smtpConfigFromValues } from "@/lib/smtpSettings";
import { normalizeLogtoEndpoint } from "@/lib/logtoCore";
import type { LogtoConfig } from "@/lib/logto";

export async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function getSettings(keys: string[]): Promise<Record<string, string | null>> {
  const rows = await prisma.appSetting.findMany({ where: { key: { in: keys } } });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(keys.map((k) => [k, map.get(k) ?? null]));
}

export async function setSetting(key: string, value: string) {
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

export async function setSettings(values: Record<string, string>) {
  await prisma.$transaction(
    Object.entries(values).map(([key, value]) =>
      prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
    )
  );
}

export type ProviderCredentials = {
  clientId: string;
  clientSecret: string;
};

export async function getMalCredentials(): Promise<ProviderCredentials | null> {
  const s = await getSettings([SETTINGS_KEYS.MAL_CLIENT_ID, SETTINGS_KEYS.MAL_CLIENT_SECRET]);
  if (!s[SETTINGS_KEYS.MAL_CLIENT_ID] || !s[SETTINGS_KEYS.MAL_CLIENT_SECRET]) return null;
  return { clientId: s[SETTINGS_KEYS.MAL_CLIENT_ID]!, clientSecret: s[SETTINGS_KEYS.MAL_CLIENT_SECRET]! };
}

export async function getAnilistCredentials(): Promise<ProviderCredentials | null> {
  const s = await getSettings([SETTINGS_KEYS.ANILIST_CLIENT_ID, SETTINGS_KEYS.ANILIST_CLIENT_SECRET]);
  if (!s[SETTINGS_KEYS.ANILIST_CLIENT_ID] || !s[SETTINGS_KEYS.ANILIST_CLIENT_SECRET]) return null;
  return { clientId: s[SETTINGS_KEYS.ANILIST_CLIENT_ID]!, clientSecret: s[SETTINGS_KEYS.ANILIST_CLIENT_SECRET]! };
}

export async function getShikimoriCredentials(): Promise<(ProviderCredentials & { appName: string }) | null> {
  const s = await getSettings([
    SETTINGS_KEYS.SHIKIMORI_CLIENT_ID,
    SETTINGS_KEYS.SHIKIMORI_CLIENT_SECRET,
    SETTINGS_KEYS.SHIKIMORI_APP_NAME,
  ]);
  if (!s[SETTINGS_KEYS.SHIKIMORI_CLIENT_ID] || !s[SETTINGS_KEYS.SHIKIMORI_CLIENT_SECRET]) return null;
  return {
    clientId: s[SETTINGS_KEYS.SHIKIMORI_CLIENT_ID]!,
    clientSecret: s[SETTINGS_KEYS.SHIKIMORI_CLIENT_SECRET]!,
    appName: s[SETTINGS_KEYS.SHIKIMORI_APP_NAME] || "AniSync",
  };
}

/** SMTP transport settings, or null when no usable host/port/From is stored. The password is included, so never send this to a client. */
export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const s = await getSettings([
    SETTINGS_KEYS.SMTP_HOST,
    SETTINGS_KEYS.SMTP_PORT,
    SETTINGS_KEYS.SMTP_SECURE,
    SETTINGS_KEYS.SMTP_USER,
    SETTINGS_KEYS.SMTP_PASSWORD,
    SETTINGS_KEYS.SMTP_FROM,
  ]);
  return smtpConfigFromValues(s);
}

export const ANILIBERTY_DEFAULT_API_BASE = "https://aniliberty.top/api/v1";

/** True only for absolute https URLs. */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** AniLiberty needs no client credentials. Enabled unless the admin explicitly set it to "false". */
export async function getAnilibertyConfig(): Promise<{ enabled: boolean; apiBase: string }> {
  const s = await getSettings([SETTINGS_KEYS.ANILIBERTY_ENABLED, SETTINGS_KEYS.ANILIBERTY_API_BASE]);
  const rawBase = (s[SETTINGS_KEYS.ANILIBERTY_API_BASE] ?? "").trim();
  const apiBase = rawBase && isHttpsUrl(rawBase) ? rawBase.replace(/\/+$/, "") : ANILIBERTY_DEFAULT_API_BASE;
  return { enabled: s[SETTINGS_KEYS.ANILIBERTY_ENABLED] !== "false", apiBase };
}

export type LogtoSettings = {
  enabled: boolean;
  /** Normalised endpoint, or null when unset or invalid. */
  endpoint: string | null;
  appId: string;
  appSecret: string;
  silentLogin: boolean;
  showButton: boolean;
  allowRegister: boolean;
  /** Link a Logto sign-in to an existing account with the same email. Off unless the admin enables it. */
  trustEmail: boolean;
};

/** Admin Logto settings. Defaults: silent login, the button and registration on; Logto itself off until enabled. */
export async function getLogtoSettings(): Promise<LogtoSettings> {
  const s = await getSettings([
    SETTINGS_KEYS.LOGTO_ENABLED,
    SETTINGS_KEYS.LOGTO_ENDPOINT,
    SETTINGS_KEYS.LOGTO_APP_ID,
    SETTINGS_KEYS.LOGTO_APP_SECRET,
    SETTINGS_KEYS.LOGTO_SILENT_LOGIN,
    SETTINGS_KEYS.LOGTO_SHOW_BUTTON,
    SETTINGS_KEYS.LOGTO_ALLOW_REGISTER,
    SETTINGS_KEYS.LOGTO_TRUST_EMAIL,
  ]);
  return {
    enabled: s[SETTINGS_KEYS.LOGTO_ENABLED] === "true",
    endpoint: normalizeLogtoEndpoint(s[SETTINGS_KEYS.LOGTO_ENDPOINT] ?? ""),
    appId: (s[SETTINGS_KEYS.LOGTO_APP_ID] ?? "").trim(),
    appSecret: s[SETTINGS_KEYS.LOGTO_APP_SECRET] ?? "",
    silentLogin: s[SETTINGS_KEYS.LOGTO_SILENT_LOGIN] !== "false",
    showButton: s[SETTINGS_KEYS.LOGTO_SHOW_BUTTON] !== "false",
    allowRegister: s[SETTINGS_KEYS.LOGTO_ALLOW_REGISTER] !== "false",
    trustEmail: s[SETTINGS_KEYS.LOGTO_TRUST_EMAIL] === "true",
  };
}

/** Logto credentials when Logto is enabled and fully configured, else null. Includes the secret: server only. */
export async function getLogtoConfig(): Promise<LogtoConfig | null> {
  const cfg = await getLogtoSettings();
  if (!cfg.enabled || !cfg.endpoint || !cfg.appId || !cfg.appSecret) return null;
  return { endpoint: cfg.endpoint, appId: cfg.appId, appSecret: cfg.appSecret };
}

/** Services that are usable (credentials present, or no credentials needed), in SERVICES order. Ids only, never secrets. */
export async function configuredServices(): Promise<ServiceId[]> {
  const [mal, anilist, shikimori, aniliberty, logto] = await Promise.all([
    getMalCredentials(),
    getAnilistCredentials(),
    getShikimoriCredentials(),
    getAnilibertyConfig(),
    getLogtoConfig(),
  ]);
  const configured: Record<ServiceId, boolean> = {
    MAL: mal !== null,
    ANILIST: anilist !== null,
    SHIKIMORI: shikimori !== null,
    ANILIBERTY: aniliberty.enabled,
    LOGTO: logto !== null,
  };
  return SERVICES.filter((s) => configured[s]);
}

/**
 * Services shown as sign-in buttons: OAuth services with credentials. Ids only.
 * Logto is shown only when its button is enabled; with `forRegister`, also only when registration is allowed.
 * Logto still signs users in silently when its button is hidden.
 */
export async function configuredLoginServices(options: { forRegister?: boolean } = {}): Promise<ServiceId[]> {
  const configured = await configuredServices();
  const services = OAUTH_LOGIN_SERVICES.filter((s) => configured.includes(s));
  if (!services.includes("LOGTO")) return services;
  const logto = await getLogtoSettings();
  const showLogto = logto.showButton && (!options.forRegister || logto.allowRegister);
  return services.filter((s) => s !== "LOGTO" || showLogto);
}

export function appUrl() {
  return process.env.APP_URL || "http://localhost:3000";
}
