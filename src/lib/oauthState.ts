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
  /** MAL only: PKCE code_verifier, generated at authorize time. */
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
