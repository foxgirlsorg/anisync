import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createLogger } from "@/lib/logger";
import { OAUTH_NONCE_COOKIE, OAUTH_NONCE_COOKIE_PATH, SERVICES, ServiceId } from "@/lib/constants";
import { nonceMatches, verifyOAuthState } from "@/lib/oauthState";
import { getMalCredentials, getAnilistCredentials, getShikimoriCredentials, appUrl } from "@/lib/settings";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";

const log = createLogger("oauth-callback");

/** Short, user-safe reason codes passed to the dashboard. Never raw error text. */
type ErrorCode = "stateInvalid" | "denied" | "generic";

/** Thrown for failures that map to a user-facing code. */
class OAuthFlowError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

function redirectToDashboard(status: "connected" | "error", service: string, code?: ErrorCode) {
  const url = new URL("/dashboard", appUrl());
  url.searchParams.set("connection", status);
  url.searchParams.set("service", service);
  if (code) url.searchParams.set("code", code);
  const res = NextResponse.redirect(url);
  // The nonce is single-use: clear it on every outcome.
  res.cookies.delete({ name: OAUTH_NONCE_COOKIE, path: OAUTH_NONCE_COOKIE_PATH });
  return res;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  const { service: rawService } = await params;
  const service = SERVICES.includes(rawService as ServiceId) ? rawService : "";
  const searchParams = req.nextUrl.searchParams;

  const providerError = searchParams.get("error");
  if (providerError) {
    log.warn("provider returned an error", { service, providerError });
    return redirectToDashboard("error", service, "denied");
  }

  const code = searchParams.get("code");
  const stateToken = searchParams.get("state");

  try {
    if (!service || !stateToken) throw new OAuthFlowError("stateInvalid");

    let state;
    try {
      state = await verifyOAuthState(stateToken);
    } catch {
      throw new OAuthFlowError("stateInvalid");
    }
    if (state.service !== service) throw new OAuthFlowError("stateInvalid");

    // Bind the flow to the browser that started it: nonce cookie must match the state.
    const nonce = req.cookies.get(OAUTH_NONCE_COOKIE)?.value;
    if (!nonce || !nonceMatches(nonce, state.nonceHash)) throw new OAuthFlowError("stateInvalid");

    // ...and to the session that started it: the current user must be the state's user.
    const sessionUser = await getCurrentUser();
    if (!sessionUser || sessionUser.id !== state.userId) throw new OAuthFlowError("stateInvalid");

    if (!code) throw new OAuthFlowError("generic");

    if (service === "MAL") {
      const creds = await getMalCredentials();
      if (!creds || !state.codeVerifier) throw new Error("MAL is not configured");
      const tokens = await mal.exchangeCode(creds.clientId, creds.clientSecret, code, state.codeVerifier);
      const profile = await mal.getProfile(tokens.accessToken);
      await saveConnection(state.userId, "MAL", tokens, profile);
    } else if (service === "ANILIST") {
      const creds = await getAnilistCredentials();
      if (!creds) throw new Error("AniList is not configured");
      const tokens = await anilist.exchangeCode(creds.clientId, creds.clientSecret, code);
      const profile = await anilist.getProfile(tokens.accessToken);
      await saveConnection(state.userId, "ANILIST", tokens, profile);
    } else {
      const creds = await getShikimoriCredentials();
      if (!creds) throw new Error("Shikimori is not configured");
      const tokens = await shikimori.exchangeCode(creds.clientId, creds.clientSecret, code, creds.appName);
      const profile = await shikimori.getProfile(tokens.accessToken, creds.appName);
      await saveConnection(state.userId, "SHIKIMORI", tokens, profile);
    }

    return redirectToDashboard("connected", service);
  } catch (err) {
    if (err instanceof OAuthFlowError) {
      log.warn("oauth callback rejected", { service, reason: err.code });
      return redirectToDashboard("error", service, err.code);
    }
    // Log only the message: the error object may carry provider response bodies with tokens.
    log.error("oauth callback failed", { service, error: (err as Error).message });
    return redirectToDashboard("error", service, "generic");
  }
}

async function saveConnection(
  userId: string,
  service: ServiceId,
  tokens: { accessToken: string; refreshToken: string | null; expiresAt: Date | null },
  profile: { externalUserId: string; externalUsername: string; scoreFormat?: string }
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
