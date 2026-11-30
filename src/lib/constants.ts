export const SERVICES = ["MAL", "ANILIST", "SHIKIMORI", "ANILIBERTY"] as const;
export type ServiceId = (typeof SERVICES)[number];

/** Services that support OAuth sign-in (login/register). AniLiberty is connect-only (device-code flow). */
export const OAUTH_LOGIN_SERVICES: readonly ServiceId[] = ["MAL", "ANILIST", "SHIKIMORI"];

export function supportsOAuthLogin(service: ServiceId): boolean {
  return OAUTH_LOGIN_SERVICES.includes(service);
}

export const RATING_ROUND_MODES = ["NEAREST", "UP", "DOWN"] as const;
export type RatingRoundMode = (typeof RATING_ROUND_MODES)[number];

export const MEDIA_KINDS = ["ANIME", "MANGA"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const SERVICE_LABELS: Record<ServiceId, string> = {
  MAL: "MyAnimeList",
  ANILIST: "AniList",
  SHIKIMORI: "Shikimori",
  ANILIBERTY: "AniLiberty",
};

export const SERVICE_INITIALS: Record<ServiceId, string> = {
  MAL: "M",
  ANILIST: "A",
  SHIKIMORI: "S",
  ANILIBERTY: "L",
};

export const SETTINGS_KEYS = {
  MAL_CLIENT_ID: "mal_client_id",
  MAL_CLIENT_SECRET: "mal_client_secret",
  ANILIST_CLIENT_ID: "anilist_client_id",
  ANILIST_CLIENT_SECRET: "anilist_client_secret",
  SHIKIMORI_CLIENT_ID: "shikimori_client_id",
  SHIKIMORI_CLIENT_SECRET: "shikimori_client_secret",
  SHIKIMORI_APP_NAME: "shikimori_app_name",
  DEFAULT_LOCALE: "default_locale",
  AUTO_DETECT_LOCALE: "auto_detect_locale",
  ANILIBERTY_ENABLED: "aniliberty_enabled",
  ANILIBERTY_API_BASE: "aniliberty_api_base",
  SMTP_HOST: "smtp_host",
  SMTP_PORT: "smtp_port",
  SMTP_SECURE: "smtp_secure",
  SMTP_USER: "smtp_user",
  SMTP_PASSWORD: "smtp_password",
  SMTP_FROM: "smtp_from",
} as const;

export const SESSION_COOKIE = "anisync_session";
export const OAUTH_NONCE_COOKIE = "anisync_oauth";
export const OAUTH_NONCE_COOKIE_PATH = "/api/connections";
/** AniLiberty device-code state (signed, httpOnly). Scoped to the AniLiberty routes only. */
export const ANILIBERTY_OTP_COOKIE = "anisync_aniliberty_otp";
export const ANILIBERTY_OTP_COOKIE_PATH = "/api/connections/ANILIBERTY";
/** Upper bound on how long a device code stays valid for this app. */
export const ANILIBERTY_OTP_MAX_AGE = 600;
