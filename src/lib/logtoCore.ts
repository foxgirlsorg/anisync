import { createHash, randomBytes } from "crypto";

/**
 * Pure helpers for the Logto (OpenID Connect) sign-in. No database, no network, so they can be unit tested.
 * The network/JWT side lives in src/lib/logto.ts and the account matching in src/lib/providerAuth.ts.
 */

export const LOGTO_SCOPE = "openid profile email";

/** Error codes Logto returns with prompt=none when no silent sign-in is possible. */
const SILENT_LOGIN_ERRORS = new Set([
  "login_required",
  "consent_required",
  "interaction_required",
  "account_selection_required",
]);

export function isSilentLoginError(code: string | null | undefined): boolean {
  return typeof code === "string" && SILENT_LOGIN_ERRORS.has(code);
}

/** PKCE code_verifier (RFC 7636): 32 random bytes, base64url without padding = 43 chars. */
export function createPkceVerifier(): string {
  return randomBytes(32).toString("base64url");
}

/** PKCE S256 code_challenge for a verifier. */
export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Random OIDC nonce, echoed back in the ID token. */
export function createOidcNonce(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Normalised form used to compare emails: trimmed and lowercased. Returns null for blank input.
 * Stored emails are trimmed but keep their case, so every comparison goes through this helper.
 */
export function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = (email ?? "").trim().toLowerCase();
  return trimmed === "" ? null : trimmed;
}

/**
 * Ids of the users whose stored email equals `email` after normalisation. Done in JS rather than SQL because
 * SQLite's LOWER() ignores non-ASCII letters, while the stored addresses may contain them.
 */
export function matchUsersByEmail(users: readonly { id: string; email: string | null }[], email: string): string[] {
  const target = normalizeEmail(email);
  if (!target) return [];
  return users.filter((u) => normalizeEmail(u.email) === target).map((u) => u.id);
}

/**
 * What a Logto sign-in does with local accounts whose email matches the identity's email.
 * "link" attaches Logto to that account, "conflict" refuses (several accounts share the email), "none" treats
 * the identity as new. Matching only happens when the admin trusts Logto's emails.
 */
export function logtoEmailMatchAction(input: { trustEmail: boolean; matchCount: number }): "link" | "conflict" | "none" {
  if (!input.trustEmail || input.matchCount <= 0) return "none";
  return input.matchCount > 1 ? "conflict" : "link";
}

/** Claims read from a Logto ID token or the userinfo response. Every field is optional on the wire. */
export type LogtoClaims = {
  sub?: unknown;
  nonce?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  username?: unknown;
  preferred_username?: unknown;
};

/** A verified Logto identity, reduced to what the app stores. */
export type LogtoIdentity = {
  /** The OIDC `sub`: the stable Logto user id. Used as the external id. */
  sub: string;
  /** Trimmed email, original case. Null when Logto gave none. */
  email: string | null;
  /** Display name: name, else username, else preferred_username, else the email's local part. Null if none. */
  displayName: string | null;
};

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * Maps verified claims to the app's identity. Throws when `sub` is missing, since without it there is
 * nothing stable to link to. Email is trusted as provided; email_verified is deliberately not required.
 */
export function identityFromClaims(claims: LogtoClaims): LogtoIdentity {
  const sub = nonEmptyString(claims.sub);
  if (!sub) throw new Error("Logto claims have no sub");
  const email = nonEmptyString(claims.email);
  const localPart = email ? email.split("@")[0] || null : null;
  const displayName =
    nonEmptyString(claims.name) ??
    nonEmptyString(claims.username) ??
    nonEmptyString(claims.preferred_username) ??
    localPart;
  return { sub, email, displayName };
}

/**
 * Whether the login page should start a silent (prompt=none) Logto check.
 * Never true when the user is signed in, the check was already tried in this browser, or the page is
 * showing an error or a logout. This is what stops a redirect loop.
 */
export function shouldTrySilentLogin(input: {
  configured: boolean;
  silentEnabled: boolean;
  loggedIn: boolean;
  triedCookie: boolean;
  hasError: boolean;
  loggedOutParam: boolean;
}): boolean {
  return (
    input.configured &&
    input.silentEnabled &&
    !input.loggedIn &&
    !input.triedCookie &&
    !input.hasError &&
    !input.loggedOutParam
  );
}

/** Token endpoint client authentication. Basic is the OIDC default when the server does not say. */
export type TokenAuthMethod = "client_secret_basic" | "client_secret_post";

export function chooseTokenAuthMethod(advertised: readonly string[] | undefined): TokenAuthMethod {
  if (!advertised || advertised.length === 0) return "client_secret_basic";
  if (advertised.includes("client_secret_basic")) return "client_secret_basic";
  if (advertised.includes("client_secret_post")) return "client_secret_post";
  return "client_secret_basic";
}

/** HTTP Basic header for client_secret_basic (RFC 6749 section 2.3.1 form-encodes both parts). */
export function basicAuthHeader(clientId: string, clientSecret: string): string {
  const raw = `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`;
  return `Basic ${Buffer.from(raw, "utf8").toString("base64")}`;
}

/** Builds the authorization request URL. `prompt=none` is only added for the silent check. */
export function buildAuthorizationUrl(args: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  prompt?: "none";
}): string {
  const url = new URL(args.authorizationEndpoint);
  url.searchParams.set("client_id", args.clientId);
  url.searchParams.set("redirect_uri", args.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", LOGTO_SCOPE);
  url.searchParams.set("state", args.state);
  url.searchParams.set("nonce", args.nonce);
  url.searchParams.set("code_challenge", args.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (args.prompt) url.searchParams.set("prompt", args.prompt);
  return url.toString();
}

/** The fields the app uses from the discovery document. */
export type LogtoDiscovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  token_endpoint_auth_methods_supported?: string[];
};

/** Validates a discovery document. Throws on anything the flow cannot work without. */
export function parseDiscovery(json: unknown): LogtoDiscovery {
  const doc = (json ?? {}) as Record<string, unknown>;
  for (const key of ["issuer", "authorization_endpoint", "token_endpoint", "jwks_uri"] as const) {
    if (typeof doc[key] !== "string" || doc[key] === "") throw new Error(`discovery is missing ${key}`);
  }
  const methods = doc.token_endpoint_auth_methods_supported;
  return {
    issuer: doc.issuer as string,
    authorization_endpoint: doc.authorization_endpoint as string,
    token_endpoint: doc.token_endpoint as string,
    jwks_uri: doc.jwks_uri as string,
    userinfo_endpoint: typeof doc.userinfo_endpoint === "string" ? doc.userinfo_endpoint : undefined,
    token_endpoint_auth_methods_supported: Array.isArray(methods) ? methods.filter((m): m is string => typeof m === "string") : undefined,
  };
}

/**
 * Accepts an admin-entered Logto endpoint (e.g. https://xxxx.logto.app). Returns the origin-plus-path without a
 * trailing slash, or null. Plain http is allowed only for localhost, for local testing.
 */
export function normalizeLogtoEndpoint(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  const localHttp = url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !localHttp) return null;
  if (url.search || url.hash) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}
