import { prisma } from "@/lib/db";
import { OAUTH_LOGIN_SERVICES, SERVICES, ServiceId, SETTINGS_KEYS } from "@/lib/constants";
import { type SmtpConfig, smtpConfigFromValues } from "@/lib/smtpSettings";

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

/** Services that are usable (credentials present, or no credentials needed), in SERVICES order. Ids only, never secrets. */
export async function configuredServices(): Promise<ServiceId[]> {
  const [mal, anilist, shikimori, aniliberty] = await Promise.all([
    getMalCredentials(),
    getAnilistCredentials(),
    getShikimoriCredentials(),
    getAnilibertyConfig(),
  ]);
  const configured: Record<ServiceId, boolean> = {
    MAL: mal !== null,
    ANILIST: anilist !== null,
    SHIKIMORI: shikimori !== null,
    ANILIBERTY: aniliberty.enabled,
  };
  return SERVICES.filter((s) => configured[s]);
}

/** Services that can be used to sign in or register: OAuth services with credentials. Ids only. */
export async function configuredLoginServices(): Promise<ServiceId[]> {
  const configured = await configuredServices();
  return OAUTH_LOGIN_SERVICES.filter((s) => configured.includes(s));
}

export function appUrl() {
  return process.env.APP_URL || "http://localhost:3000";
}
