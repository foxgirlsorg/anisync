import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  LOGTO_FLOW_COOKIE,
  OAUTH_NONCE_COOKIE,
  OAUTH_NONCE_COOKIE_PATH,
  SERVICE_LABELS,
  SERVICES,
  ServiceId,
  supportsOAuthLogin,
} from "@/lib/constants";
import { hashOAuthNonce, OAuthIntent } from "@/lib/oauthState";
import { buildAuthorizeUrl, loginErrorUrl, ProviderNotConfiguredError, startLogtoFlow } from "@/lib/providerAuth";
import { LogtoProtocolError } from "@/lib/logto";
import { handleApiError } from "@/lib/apiError";
import { appUrl } from "@/lib/settings";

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

/**
 * Starts an OAuth flow. A signed-in user always gets a `connect` flow. Otherwise
 * the caller must ask for `?intent=login` or `?intent=register`.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  try {
    const { service: rawService } = await params;
    if (!SERVICES.includes(rawService as ServiceId)) {
      return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    }
    const service = rawService as ServiceId;
    if (!supportsOAuthLogin(service)) {
      return NextResponse.json({ error: "notOAuth" }, { status: 400 });
    }

    let intent: OAuthIntent;
    let userId: string | undefined;
    const sessionUser = await getCurrentUser();
    if (sessionUser) {
      intent = "connect";
      userId = sessionUser.id;
    } else {
      const requested = req.nextUrl.searchParams.get("intent");
      if (requested !== "login" && requested !== "register") {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
      }
      intent = requested;
    }

    const nonce = randomBytes(32).toString("hex");
    try {
      if (service === "LOGTO") {
        // Only a logged-out login may ask for a silent answer; connect always shows Logto's own UI.
        const silent = intent === "login" && req.nextUrl.searchParams.get("prompt") === "none";
        const { url, flowToken } = await startLogtoFlow({
          intent,
          userId,
          nonceHash: hashOAuthNonce(nonce),
          prompt: silent ? "none" : undefined,
        });
        const res = redirectWithNonce(url, nonce);
        res.cookies.set(LOGTO_FLOW_COOKIE, flowToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: OAUTH_NONCE_COOKIE_PATH,
          maxAge: OAUTH_NONCE_MAX_AGE,
        });
        return res;
      }
      const url = await buildAuthorizeUrl({ service, intent, userId, nonceHash: hashOAuthNonce(nonce) });
      return redirectWithNonce(url, nonce);
    } catch (err) {
      if (err instanceof LogtoProtocolError) {
        // Logto unreachable or misconfigured. A silent check just gives up quietly.
        if (intent === "connect") {
          return NextResponse.json({ error: `${SERVICE_LABELS[service]} is unavailable right now.` }, { status: 502 });
        }
        if (req.nextUrl.searchParams.get("prompt") === "none") {
          return NextResponse.redirect(new URL("/login?silent=failed", appUrl()));
        }
        return NextResponse.redirect(loginErrorUrl("generic"));
      }
      if (err instanceof ProviderNotConfiguredError) {
        if (intent === "connect") {
          return NextResponse.json(
            { error: `${SERVICE_LABELS[service]} is not configured yet. Ask an admin to add API keys.` },
            { status: 400 }
          );
        }
        return NextResponse.redirect(loginErrorUrl("notConfigured"));
      }
      throw err;
    }
  } catch (err) {
    return handleApiError(err);
  }
}
