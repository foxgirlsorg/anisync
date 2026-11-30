import { prisma } from "@/lib/db";
import { ServiceId } from "@/lib/constants";
import { importableDisplayName } from "@/lib/displayName";
import { createOAuthState, OAuthIntent, randomCodeVerifier } from "@/lib/oauthState";
import { appUrl, getMalCredentials, getAnilistCredentials, getShikimoriCredentials } from "@/lib/settings";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";
import type { ExternalProfile, OAuthCredentials } from "@/lib/providers/types";

/** Short, user-safe reason codes. Never raw provider error text. */
export type OAuthErrorCode = "stateInvalid" | "denied" | "notConfigured" | "alreadyLinked" | "generic";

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

async function findOwner(service: ServiceId, externalUserId: string) {
  const conn = await prisma.serviceConnection.findUnique({
    where: { service_externalUserId: { service, externalUserId } },
    select: { id: true, userId: true },
  });
  return conn ? { connectionId: conn.id, userId: conn.userId } : null;
}
