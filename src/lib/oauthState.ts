import { createHash, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { ServiceId } from "@/lib/constants";

const encoder = new TextEncoder();

/** Audience claim that keeps OAuth state tokens from being accepted as session JWTs (and vice versa). */
const OAUTH_STATE_AUDIENCE = "oauth-state";

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return encoder.encode(secret);
}

/** What the OAuth round-trip is for. `connect` links to the signed-in user; `login`/`register` start logged out. */
export type OAuthIntent = "connect" | "login" | "register";

export const OAUTH_INTENTS: readonly OAuthIntent[] = ["connect", "login", "register"];

export type OAuthState = {
  intent: OAuthIntent;
  /** Set only for `connect`: the signed-in user who started the flow. */
  userId?: string;
  service: ServiceId;
  /** sha256 hex of the random nonce stored in the browser's `anisync_oauth` cookie. */
  nonceHash: string;
  /** MAL only: PKCE code_verifier, generated at authorize time. (Logto keeps its verifier in the flow cookie.) */
  codeVerifier?: string;
};

/** Signed, short-lived token carried as the OAuth `state` param — avoids
 * needing a server-side pending-authorization table. */
export async function createOAuthState(state: OAuthState): Promise<string> {
  return new SignJWT(state)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .setAudience(OAUTH_STATE_AUDIENCE)
    .sign(secretKey());
}

export async function verifyOAuthState(token: string): Promise<OAuthState> {
  const { payload } = await jwtVerify(token, secretKey(), {
    audience: OAUTH_STATE_AUDIENCE,
    algorithms: ["HS256"],
  });
  return payload as unknown as OAuthState;
}

/** Audience for the AniLiberty device-code cookie, so it cannot be replayed as OAuth state or a session. */
const ANILIBERTY_OTP_AUDIENCE = "aniliberty-otp";

/** What the AniLiberty device-code flow remembers between start and poll. Never returned to the browser as JSON. */
export type AnilibertyOtpState = {
  /** Random per-attempt device id sent to AniLiberty. */
  deviceId: string;
  /** The one-time code shown to the user. */
  code: string;
  /** The signed-in user who started the flow. */
  userId: string;
};

/** Signed, short-lived httpOnly cookie payload for the AniLiberty device-code flow. */
export async function createAnilibertyOtpState(state: AnilibertyOtpState, ttlSeconds: number): Promise<string> {
  return new SignJWT({ ...state })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .setAudience(ANILIBERTY_OTP_AUDIENCE)
    .sign(secretKey());
}

/** Throws when the signature, audience or expiry is wrong. */
export async function verifyAnilibertyOtpState(token: string): Promise<AnilibertyOtpState> {
  const { payload } = await jwtVerify(token, secretKey(), {
    audience: ANILIBERTY_OTP_AUDIENCE,
    algorithms: ["HS256"],
  });
  const { deviceId, code, userId } = payload as Record<string, unknown>;
  if (typeof deviceId !== "string" || typeof code !== "string" || typeof userId !== "string") {
    throw new Error("malformed AniLiberty OTP state");
  }
  return { deviceId, code, userId };
}

/** Audience for the Logto flow cookie, so it cannot be replayed as OAuth state, a session or an AniLiberty cookie. */
const LOGTO_FLOW_AUDIENCE = "logto-flow";

/** What a Logto round-trip must remember between authorize and callback. Lives only in an httpOnly cookie. */
export type LogtoFlowState = {
  /** PKCE code_verifier. Must never appear in the authorize URL or the state token. */
  codeVerifier: string;
  /** OIDC nonce, required to equal the nonce claim of the ID token. */
  nonce: string;
};

/** Signed, 10 minute cookie payload for a Logto flow. */
export async function createLogtoFlowToken(state: LogtoFlowState): Promise<string> {
  return new SignJWT({ ...state })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .setAudience(LOGTO_FLOW_AUDIENCE)
    .sign(secretKey());
}

/** Throws when the signature, audience or expiry is wrong, or the payload is malformed. */
export async function verifyLogtoFlowToken(token: string): Promise<LogtoFlowState> {
  const { payload } = await jwtVerify(token, secretKey(), {
    audience: LOGTO_FLOW_AUDIENCE,
    algorithms: ["HS256"],
  });
  const { codeVerifier, nonce } = payload as Record<string, unknown>;
  if (typeof codeVerifier !== "string" || typeof nonce !== "string") throw new Error("malformed Logto flow state");
  return { codeVerifier, nonce };
}

/** sha256 hex digest of a nonce; the digest goes into the state, the nonce goes into the cookie. */
export function hashOAuthNonce(nonce: string): string {
  return createHash("sha256").update(nonce).digest("hex");
}

/** Constant-time check that a cookie nonce matches the digest carried in the state. */
export function nonceMatches(nonce: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOAuthNonce(nonce), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function randomCodeVerifier(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = new Uint8Array(96);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
