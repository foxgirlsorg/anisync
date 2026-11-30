import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import {
  basicAuthHeader,
  buildAuthorizationUrl,
  chooseTokenAuthMethod,
  type LogtoClaims,
  type LogtoDiscovery,
  parseDiscovery,
} from "@/lib/logtoCore";

/** Admin-configured Logto application. `appSecret` never leaves the server. */
export type LogtoConfig = {
  endpoint: string;
  appId: string;
  appSecret: string;
};

/** Raised for any protocol-level failure (bad discovery, token exchange or ID token). Never carries raw provider bodies. */
export class LogtoProtocolError extends Error {
  constructor(readonly reason: "discovery" | "token" | "idToken" | "nonce" | "userinfo") {
    super(`logto ${reason} failed`);
  }
}

const DISCOVERY_TTL_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
/** Asymmetric algorithms only. `none` and HMAC are never accepted for an ID token from the provider. */
const ID_TOKEN_ALGORITHMS = ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"];

type CachedDiscovery = { doc: LogtoDiscovery; jwks: JWTVerifyGetKey; expiresAt: number };
const discoveryCache = new Map<string, CachedDiscovery>();

/** Redirect URI registered in the Logto app. Same path shape as the other providers. */
export function logtoRedirectUri(appUrl: string): string {
  return `${appUrl}/api/connections/LOGTO/callback`;
}

/** Discovery document and JWKS for an endpoint, cached briefly so every sign-in does not refetch them. */
async function discover(endpoint: string): Promise<CachedDiscovery> {
  const cached = discoveryCache.get(endpoint);
  if (cached && cached.expiresAt > Date.now()) return cached;

  let json: unknown;
  try {
    const res = await fetch(`${endpoint}/oidc/.well-known/openid-configuration`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new LogtoProtocolError("discovery");
    json = await res.json();
  } catch {
    throw new LogtoProtocolError("discovery");
  }

  let doc: LogtoDiscovery;
  try {
    doc = parseDiscovery(json);
  } catch {
    throw new LogtoProtocolError("discovery");
  }
  const entry: CachedDiscovery = {
    doc,
    jwks: createRemoteJWKSet(new URL(doc.jwks_uri), { timeoutDuration: REQUEST_TIMEOUT_MS }),
    expiresAt: Date.now() + DISCOVERY_TTL_MS,
  };
  discoveryCache.set(endpoint, entry);
  return entry;
}

/** Authorization URL for the browser. `prompt: "none"` asks Logto for a silent answer only. */
export async function logtoAuthorizeUrl(args: {
  config: LogtoConfig;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  prompt?: "none";
}): Promise<string> {
  const { doc } = await discover(args.config.endpoint);
  return buildAuthorizationUrl({
    authorizationEndpoint: doc.authorization_endpoint,
    clientId: args.config.appId,
    redirectUri: args.redirectUri,
    state: args.state,
    nonce: args.nonce,
    codeChallenge: args.codeChallenge,
    prompt: args.prompt,
  });
}

/** Exchanges the code with the PKCE verifier. Returns the raw ID token and access token. */
export async function exchangeLogtoCode(args: {
  config: LogtoConfig;
  redirectUri: string;
  code: string;
  codeVerifier: string;
}): Promise<{ idToken: string; accessToken: string | null }> {
  const { doc } = await discover(args.config.endpoint);
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: args.redirectUri,
    code_verifier: args.codeVerifier,
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  if (chooseTokenAuthMethod(doc.token_endpoint_auth_methods_supported) === "client_secret_basic") {
    headers.Authorization = basicAuthHeader(args.config.appId, args.config.appSecret);
  } else {
    form.set("client_id", args.config.appId);
    form.set("client_secret", args.config.appSecret);
  }

  let json: { id_token?: unknown; access_token?: unknown };
  try {
    const res = await fetch(doc.token_endpoint, {
      method: "POST",
      headers,
      body: form,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new LogtoProtocolError("token");
    json = (await res.json()) as typeof json;
  } catch (err) {
    if (err instanceof LogtoProtocolError) throw err;
    throw new LogtoProtocolError("token");
  }
  if (typeof json.id_token !== "string" || json.id_token === "") throw new LogtoProtocolError("token");
  return {
    idToken: json.id_token,
    accessToken: typeof json.access_token === "string" ? json.access_token : null,
  };
}

/**
 * Verifies the ID token signature (JWKS), issuer, audience, expiry and nonce, then returns its claims.
 * Throws LogtoProtocolError("nonce") when the nonce differs, and "idToken" for everything else.
 */
export async function verifyLogtoIdToken(args: {
  config: LogtoConfig;
  idToken: string;
  expectedNonce: string;
}): Promise<LogtoClaims> {
  const { doc, jwks } = await discover(args.config.endpoint);
  let payload: LogtoClaims;
  try {
    const verified = await jwtVerify(args.idToken, jwks, {
      issuer: doc.issuer,
      audience: args.config.appId,
      algorithms: ID_TOKEN_ALGORITHMS,
    });
    payload = verified.payload as LogtoClaims;
  } catch {
    throw new LogtoProtocolError("idToken");
  }
  if (payload.nonce !== args.expectedNonce) throw new LogtoProtocolError("nonce");
  return payload;
}

/** Userinfo claims for an access token. Used only to fill email/name the ID token did not carry. */
export async function fetchLogtoUserinfo(config: LogtoConfig, accessToken: string): Promise<LogtoClaims> {
  const { doc } = await discover(config.endpoint);
  if (!doc.userinfo_endpoint) throw new LogtoProtocolError("userinfo");
  try {
    const res = await fetch(doc.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new LogtoProtocolError("userinfo");
    return (await res.json()) as LogtoClaims;
  } catch (err) {
    if (err instanceof LogtoProtocolError) throw err;
    throw new LogtoProtocolError("userinfo");
  }
}

/** Test hook: forget cached discovery so a changed endpoint is picked up immediately. */
export function clearLogtoDiscoveryCache() {
  discoveryCache.clear();
}
