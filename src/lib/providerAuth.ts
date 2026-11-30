import { prisma } from "@/lib/db";
import type { KnownOAuthErrorCode } from "@/lib/oauthErrors";
import { isSyncService, ServiceId } from "@/lib/constants";
import { importableDisplayName } from "@/lib/displayName";
import {
  createLogtoFlowToken,
  createOAuthState,
  LogtoFlowState,
  OAuthIntent,
  randomCodeVerifier,
} from "@/lib/oauthState";
import {
  appUrl,
  getAnilistCredentials,
  getLogtoConfig,
  getLogtoSettings,
  getMalCredentials,
  getShikimoriCredentials,
} from "@/lib/settings";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";
import type { ExternalProfile, OAuthCredentials } from "@/lib/providers/types";
import {
  createOidcNonce,
  createPkceVerifier,
  type LogtoClaims,
  type LogtoIdentity,
  identityFromClaims,
  matchUsersByEmail,
  pkceChallenge,
} from "@/lib/logtoCore";
import {
  exchangeLogtoCode,
  fetchLogtoUserinfo,
  LogtoConfig,
  LogtoProtocolError,
  logtoAuthorizeUrl,
  logtoRedirectUri,
  verifyLogtoIdToken,
} from "@/lib/logto";

/** Short, user-safe reason codes. Never raw provider error text. */
export type OAuthErrorCode = KnownOAuthErrorCode;

/** Thrown for failures that map to a user-facing code. */
export class OAuthFlowError extends Error {
  constructor(readonly code: OAuthErrorCode) {
    super(code);
  }
}

/** The admin has not entered the provider's client credentials. */
export class ProviderNotConfiguredError extends OAuthFlowError {
  constructor() {
    super("notConfigured");
  }
}

/** Logged-out failures land on the login page with a short code. */
export function loginErrorUrl(code: OAuthErrorCode): URL {
  const url = new URL("/login", appUrl());
  url.searchParams.set("oauth", "error");
  url.searchParams.set("code", code);
  return url;
}

/** Builds the provider authorize URL and the signed state carried through it. */
export async function buildAuthorizeUrl(args: {
  service: ServiceId;
  intent: OAuthIntent;
  userId?: string;
  nonceHash: string;
}): Promise<string> {
  const { service, intent, userId, nonceHash } = args;

  // Logto has its own flow (PKCE verifier and nonce live in a cookie); see startLogtoFlow.
  if (service === "LOGTO") throw new OAuthFlowError("generic");

  if (service === "MAL") {
    const creds = await getMalCredentials();
    if (!creds) throw new ProviderNotConfiguredError();
    const codeVerifier = randomCodeVerifier();
    const state = await createOAuthState({ intent, userId, service, nonceHash, codeVerifier });
    return mal.buildAuthorizeUrl(creds.clientId, state, codeVerifier);
  }

  if (service === "ANILIST") {
    const creds = await getAnilistCredentials();
    if (!creds) throw new ProviderNotConfiguredError();
    const state = await createOAuthState({ intent, userId, service, nonceHash });
    return anilist.buildAuthorizeUrl(creds.clientId, state);
  }

  const creds = await getShikimoriCredentials();
  if (!creds) throw new ProviderNotConfiguredError();
  const state = await createOAuthState({ intent, userId, service, nonceHash });
  return shikimori.buildAuthorizeUrl(creds.clientId, state);
}

/** Exchanges the authorization code and fetches the remote account profile. */
export async function exchangeAndFetchProfile(
  service: ServiceId,
  code: string,
  codeVerifier?: string
): Promise<{ tokens: OAuthCredentials; profile: ExternalProfile }> {
  if (service === "LOGTO") throw new OAuthFlowError("generic");

  if (service === "MAL") {
    const creds = await getMalCredentials();
    if (!creds) throw new ProviderNotConfiguredError();
    if (!codeVerifier) throw new OAuthFlowError("stateInvalid");
    const tokens = await mal.exchangeCode(creds.clientId, creds.clientSecret, code, codeVerifier);
    return { tokens, profile: await mal.getProfile(tokens.accessToken) };
  }

  if (service === "ANILIST") {
    const creds = await getAnilistCredentials();
    if (!creds) throw new ProviderNotConfiguredError();
    const tokens = await anilist.exchangeCode(creds.clientId, creds.clientSecret, code);
    return { tokens, profile: await anilist.getProfile(tokens.accessToken) };
  }

  const creds = await getShikimoriCredentials();
  if (!creds) throw new ProviderNotConfiguredError();
  const tokens = await shikimori.exchangeCode(creds.clientId, creds.clientSecret, code, creds.appName);
  return { tokens, profile: await shikimori.getProfile(tokens.accessToken, creds.appName) };
}

/**
 * Completes an OAuth round-trip and returns the id of the local user that owns
 * the connection: the signed-in user for `connect`, or the matching/new account
 * for `login`/`register`.
 */
export async function completeOAuthFlow(input: {
  service: ServiceId;
  code: string;
  codeVerifier?: string;
  intent: OAuthIntent;
  userId?: string;
}): Promise<string> {
  const { tokens, profile } = await exchangeAndFetchProfile(input.service, input.code, input.codeVerifier);
  try {
    if (input.intent === "connect") {
      if (!input.userId) throw new OAuthFlowError("stateInvalid");
      await linkToUser(input.userId, input.service, tokens, profile);
      return input.userId;
    }
    return await loginOrRegister(input.service, tokens, profile);
  } catch (err) {
    // Concurrent flows for the same external account hit the unique index.
    if ((err as { code?: unknown } | null)?.code === "P2002") throw new OAuthFlowError("alreadyLinked");
    throw err;
  }
}

/**
 * Links the remote account to the signed-in user; refuses if another user already owns it.
 * Shared by the OAuth callback and the AniLiberty device-code flow.
 */
export async function linkToUser(
  userId: string,
  service: ServiceId,
  tokens: OAuthCredentials,
  profile: ExternalProfile
) {
  const owner = await findOwner(service, profile.externalUserId);
  if (owner && owner.userId !== userId) throw new OAuthFlowError("alreadyLinked");

  try {
    await writeConnection(userId, service, tokens, profile);
    await importDisplayName(userId, profile);
  } catch (err) {
    // A concurrent link for the same external account hits the unique index.
    if ((err as { code?: unknown } | null)?.code === "P2002") throw new OAuthFlowError("alreadyLinked");
    throw err;
  }
}

/**
 * Fills a blank displayName from the connected service's username. The write is conditional on the
 * row still being blank, so a concurrent edit is never overwritten.
 */
async function importDisplayName(userId: string, profile: ExternalProfile) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  const name = importableDisplayName(user?.displayName, profile);
  if (!name) return;
  await prisma.user.updateMany({
    where: { id: userId, OR: [{ displayName: null }, { displayName: "" }] },
    data: { displayName: name },
  });
}

async function writeConnection(
  userId: string,
  service: ServiceId,
  tokens: OAuthCredentials,
  profile: ExternalProfile
) {
  await prisma.serviceConnection.upsert({
    where: { userId_service: { userId, service } },
    create: {
      userId,
      service,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.expiresAt,
      externalUserId: profile.externalUserId,
      externalUsername: profile.externalUsername,
      scoreFormat: profile.scoreFormat ?? null,
    },
    update: {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenExpiresAt: tokens.expiresAt,
      externalUserId: profile.externalUserId,
      externalUsername: profile.externalUsername,
      scoreFormat: profile.scoreFormat ?? null,
    },
  });
  const config = await prisma.syncConfig.upsert({ where: { userId }, create: { userId }, update: {} });
  // Identity-only services (Logto) never become sync destinations.
  if (!isSyncService(service)) return;
  await prisma.syncDestinationConfig.upsert({
    where: { syncConfigId_service: { syncConfigId: config.id, service } },
    create: { service, syncConfigId: config.id },
    update: {},
  });
}

/**
 * Logged-out sign-in: an existing owner gets fresh tokens and is signed in;
 * an unknown account becomes a new passwordless user whose source is this service.
 */
async function loginOrRegister(service: ServiceId, tokens: OAuthCredentials, profile: ExternalProfile): Promise<string> {
  const owner = await findOwner(service, profile.externalUserId);
  if (owner) {
    await prisma.serviceConnection.update({
      where: { id: owner.connectionId },
      data: { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, tokenExpiresAt: tokens.expiresAt },
    });
    return owner.userId;
  }

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email: null, passwordHash: null, isAdmin: false, displayName: importableDisplayName(null, profile) },
    });
    await tx.syncConfig.create({ data: { userId: created.id, sourceService: service } });
    await tx.serviceConnection.create({
      data: {
        userId: created.id,
        service,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        tokenExpiresAt: tokens.expiresAt,
        externalUserId: profile.externalUserId,
        externalUsername: profile.externalUsername,
        scoreFormat: profile.scoreFormat ?? null,
      },
    });
    return created;
  });
  return user.id;
}

/**
 * Starts a Logto authorization. The PKCE verifier and OIDC nonce go into the returned flow token, which the
 * caller stores in an httpOnly cookie. Only the challenge and nonce appear in the URL.
 */
export async function startLogtoFlow(args: {
  intent: OAuthIntent;
  userId?: string;
  nonceHash: string;
  prompt?: "none";
}): Promise<{ url: string; flowToken: string }> {
  const config = await getLogtoConfig();
  if (!config) throw new ProviderNotConfiguredError();
  const codeVerifier = createPkceVerifier();
  const nonce = createOidcNonce();
  const state = await createOAuthState({ intent: args.intent, userId: args.userId, service: "LOGTO", nonceHash: args.nonceHash });
  const url = await logtoAuthorizeUrl({
    config,
    redirectUri: logtoRedirectUri(appUrl()),
    state,
    nonce,
    codeChallenge: pkceChallenge(codeVerifier),
    prompt: args.prompt,
  });
  const flowToken = await createLogtoFlowToken({ codeVerifier, nonce });
  return { url, flowToken };
}

/**
 * Completes a Logto round-trip: exchanges the code, verifies the ID token, then links or signs in the account.
 * Returns the local user id. Throws OAuthFlowError with a user-safe code on every failure.
 */
export async function completeLogtoFlow(input: {
  code: string;
  flow: LogtoFlowState;
  intent: OAuthIntent;
  userId?: string;
}): Promise<string> {
  const config = await getLogtoConfig();
  if (!config) throw new ProviderNotConfiguredError();

  let identity: LogtoIdentity;
  let accessToken: string | null;
  try {
    const exchanged = await exchangeLogtoCode({
      config,
      redirectUri: logtoRedirectUri(appUrl()),
      code: input.code,
      codeVerifier: input.flow.codeVerifier,
    });
    accessToken = exchanged.accessToken;
    const claims = await verifyLogtoIdToken({ config, idToken: exchanged.idToken, expectedNonce: input.flow.nonce });
    identity = identityFromClaims(await withUserinfoFallback(config, claims, accessToken));
  } catch (err) {
    if (err instanceof LogtoProtocolError) {
      // A nonce mismatch means the ID token belongs to another flow.
      throw new OAuthFlowError(err.reason === "nonce" ? "stateInvalid" : "generic");
    }
    if (err instanceof OAuthFlowError) throw err;
    throw new OAuthFlowError("generic");
  }

  try {
    if (input.intent === "connect") {
      if (!input.userId) throw new OAuthFlowError("stateInvalid");
      await linkToUser(input.userId, "LOGTO", logtoTokens(), logtoProfile(identity));
      return input.userId;
    }
    return await loginOrRegisterLogto(identity, accessToken);
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2002") throw new OAuthFlowError("alreadyLinked");
    throw err;
  }
}

/** Logto keeps no provider tokens: sync never runs against it, so nothing needs refreshing. */
function logtoTokens(): OAuthCredentials {
  return { accessToken: "", refreshToken: null, expiresAt: null };
}

function logtoProfile(identity: LogtoIdentity): ExternalProfile {
  return { externalUserId: identity.sub, externalUsername: identity.displayName ?? identity.email ?? identity.sub };
}

/** Fills email/name the ID token left out from the userinfo endpoint. The subject must still match. */
async function withUserinfoFallback(
  config: LogtoConfig,
  claims: LogtoClaims,
  accessToken: string | null
): Promise<LogtoClaims> {
  const needsFill = claims.email === undefined || (claims.name === undefined && claims.username === undefined);
  if (!needsFill || !accessToken) return claims;
  const info = await fetchLogtoUserinfo(config, accessToken);
  if (info.sub !== undefined && info.sub !== claims.sub) throw new OAuthFlowError("generic");
  const merged: LogtoClaims = { ...claims };
  for (const key of ["email", "name", "username", "preferred_username"] as const) {
    if (merged[key] === undefined && info[key] !== undefined) merged[key] = info[key];
  }
  return merged;
}

/**
 * Logged-out Logto sign-in, in this order:
 * 1. an existing LOGTO connection with this sub signs that user in;
 * 2. else a user whose email matches (trimmed, case-insensitive) gets the LOGTO connection attached;
 * 3. else a new passwordless user is created, unless registration is closed.
 * Logto's email_verified is deliberately not required: the admin chose to trust Logto's email.
 */
async function loginOrRegisterLogto(identity: LogtoIdentity, accessToken: string | null): Promise<string> {
  const profile = logtoProfile(identity);
  const owner = await findOwner("LOGTO", identity.sub);
  if (owner) return owner.userId;

  const tokens: OAuthCredentials = { accessToken: accessToken ?? "", refreshToken: null, expiresAt: null };

  if (identity.email) {
    const candidates = await prisma.user.findMany({
      where: { email: { not: null } },
      select: { id: true, email: true },
    });
    const matches = matchUsersByEmail(candidates, identity.email);
    if (matches.length > 1) throw new OAuthFlowError("emailConflict");
    if (matches.length === 1) {
      const userId = matches[0];
      const existing = await prisma.serviceConnection.findUnique({
        where: { userId_service: { userId, service: "LOGTO" } },
        select: { externalUserId: true },
      });
      // The account already has a different Logto identity linked; never swap it silently.
      if (existing && existing.externalUserId !== identity.sub) throw new OAuthFlowError("alreadyLinked");
      await linkToUser(userId, "LOGTO", tokens, profile);
      return userId;
    }
  }

  const settings = await getLogtoSettings();
  if (!settings.allowRegister) throw new OAuthFlowError("registrationClosed");

  // Count and create in one serializable transaction so two concurrent first sign-ins can't both become admin.
  const user = await prisma.$transaction(
    async (tx) => {
      const isFirstUser = (await tx.user.count()) === 0;
      const created = await tx.user.create({
        data: {
          email: identity.email,
          passwordHash: null,
          isAdmin: isFirstUser,
          displayName: importableDisplayName(null, profile),
        },
      });
      await tx.syncConfig.create({ data: { userId: created.id } });
      await tx.serviceConnection.create({
        data: {
          userId: created.id,
          service: "LOGTO",
          accessToken: tokens.accessToken,
          refreshToken: null,
          tokenExpiresAt: null,
          externalUserId: profile.externalUserId,
          externalUsername: profile.externalUsername,
          scoreFormat: null,
        },
      });
      return created;
    },
    { isolationLevel: "Serializable" }
  );
  return user.id;
}

async function findOwner(service: ServiceId, externalUserId: string) {
  const conn = await prisma.serviceConnection.findUnique({
    where: { service_externalUserId: { service, externalUserId } },
    select: { id: true, userId: true },
  });
  return conn ? { connectionId: conn.id, userId: conn.userId } : null;
}
