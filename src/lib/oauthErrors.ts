/**
 * User-facing OAuth/Logto failure codes shown on the login page and the dashboard. Keep in step with
 * `OAuthErrorCode` in src/lib/providerAuth.ts and the `oauthError` / `notice.reasons` message keys.
 */
export const OAUTH_ERROR_CODES = [
  "alreadyLinked",
  "stateInvalid",
  "denied",
  "notConfigured",
  "generic",
  "registrationClosed",
  "emailConflict",
] as const;

export type KnownOAuthErrorCode = (typeof OAUTH_ERROR_CODES)[number];

/** Maps a URL `code` parameter to a known code. Anything unknown becomes "generic". */
export function knownOAuthErrorCode(raw: string | null | undefined): KnownOAuthErrorCode {
  return (OAUTH_ERROR_CODES as readonly string[]).includes(raw ?? "") ? (raw as KnownOAuthErrorCode) : "generic";
}
