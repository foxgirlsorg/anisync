/** Every service an account can be linked to. Logto is identity-only (sign-in), never a sync list. */
export const SERVICES = ["MAL", "ANILIST", "SHIKIMORI", "ANILIBERTY", "LOGTO"] as const;
export type ServiceId = (typeof SERVICES)[number];

/** Services that hold anime/manga lists and can be a sync source or destination. Use this for all sync and list UI. */
export const SYNC_SERVICES = ["MAL", "ANILIST", "SHIKIMORI", "ANILIBERTY"] as const;
export type SyncServiceId = (typeof SYNC_SERVICES)[number];

export function isSyncService(service: string): service is SyncServiceId {
  return (SYNC_SERVICES as readonly string[]).includes(service);
}

/** Services that support OAuth sign-in (login/register). AniLiberty is connect-only (device-code flow). Logto is sign-in only. */
export const OAUTH_LOGIN_SERVICES: readonly ServiceId[] = ["MAL", "ANILIST", "SHIKIMORI", "LOGTO"];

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
  LOGTO: "Logto",
};

export const SERVICE_INITIALS: Record<ServiceId, string> = {
  MAL: "M",
  ANILIST: "A",
  SHIKIMORI: "S",
  ANILIBERTY: "L",
  LOGTO: "G",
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
  LOGTO_ENABLED: "logto_enabled",
  LOGTO_ENDPOINT: "logto_endpoint",
  LOGTO_APP_ID: "logto_app_id",
  LOGTO_APP_SECRET: "logto_app_secret",
  LOGTO_SILENT_LOGIN: "logto_silent_login",
  LOGTO_SHOW_BUTTON: "logto_show_button",
  LOGTO_ALLOW_REGISTER: "logto_allow_register",
  LOGTO_TRUST_EMAIL: "logto_trust_email",
} as const;

export const SESSION_COOKIE = "anisync_session";
export const OAUTH_NONCE_COOKIE = "anisync_oauth";
export const OAUTH_NONCE_COOKIE_PATH = "/api/connections";
/** Logto only: signed httpOnly cookie holding the PKCE verifier and OIDC nonce for one flow. Never put in the URL. */
export const LOGTO_FLOW_COOKIE = "anisync_logto_flow";
/** Set once a silent Logto check has been attempted (or the user logged out), so /login never retries in a loop. */
export const SILENT_TRIED_COOKIE = "anisync_silent_tried";
export const SILENT_TRIED_MAX_AGE = 60 * 60;
/** AniLiberty device-code state (signed, httpOnly). Scoped to the AniLiberty routes only. */
export const ANILIBERTY_OTP_COOKIE = "anisync_aniliberty_otp";
export const ANILIBERTY_OTP_COOKIE_PATH = "/api/connections/ANILIBERTY";
/** Upper bound on how long a device code stays valid for this app. */
export const ANILIBERTY_OTP_MAX_AGE = 600;
