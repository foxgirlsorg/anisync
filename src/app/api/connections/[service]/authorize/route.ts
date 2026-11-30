import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { OAUTH_NONCE_COOKIE, OAUTH_NONCE_COOKIE_PATH, SERVICES, ServiceId } from "@/lib/constants";
import { createOAuthState, hashOAuthNonce, randomCodeVerifier } from "@/lib/oauthState";
import { getMalCredentials, getAnilistCredentials, getShikimoriCredentials } from "@/lib/settings";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";
import { handleApiError } from "@/lib/apiError";

const OAUTH_NONCE_MAX_AGE = 600;

/** Redirects to the provider and binds the flow to this browser via a nonce cookie. */
function redirectWithNonce(url: string, nonce: string) {
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: OAUTH_NONCE_COOKIE_PATH,
    maxAge: OAUTH_NONCE_MAX_AGE,
  });
  return res;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  try {
    const user = await requireUser();
    const { service } = await params;
    if (!SERVICES.includes(service as ServiceId)) {
      return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    }

    const nonce = randomBytes(32).toString("hex");
    const nonceHash = hashOAuthNonce(nonce);

    if (service === "MAL") {
      const creds = await getMalCredentials();
      if (!creds) return NextResponse.json({ error: "MAL is not configured yet. Ask an admin to add API keys." }, { status: 400 });
      const codeVerifier = randomCodeVerifier();
      const state = await createOAuthState({ userId: user.id, service: "MAL", nonceHash, codeVerifier });
      return redirectWithNonce(mal.buildAuthorizeUrl(creds.clientId, state, codeVerifier), nonce);
    }

    if (service === "ANILIST") {
      const creds = await getAnilistCredentials();
      if (!creds) return NextResponse.json({ error: "AniList is not configured yet. Ask an admin to add API keys." }, { status: 400 });
      const state = await createOAuthState({ userId: user.id, service: "ANILIST", nonceHash });
      return redirectWithNonce(anilist.buildAuthorizeUrl(creds.clientId, state), nonce);
    }

    const creds = await getShikimoriCredentials();
    if (!creds) return NextResponse.json({ error: "Shikimori is not configured yet. Ask an admin to add API keys." }, { status: 400 });
    const state = await createOAuthState({ userId: user.id, service: "SHIKIMORI", nonceHash });
    return redirectWithNonce(shikimori.buildAuthorizeUrl(creds.clientId, state), nonce);
  } catch (err) {
    return handleApiError(err);
  }
}
