import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { createLogger } from "@/lib/logger";
import { LOGTO_FLOW_COOKIE, OAUTH_NONCE_COOKIE, OAUTH_NONCE_COOKIE_PATH, SERVICES, ServiceId } from "@/lib/constants";
import {
  nonceMatches,
  OAUTH_INTENTS,
  OAuthState,
  verifyLogtoFlowToken,
  verifyOAuthState,
} from "@/lib/oauthState";
import { appUrl } from "@/lib/settings";
import { isSilentLoginError } from "@/lib/logtoCore";
import {
  completeLogtoFlow,
  completeOAuthFlow,
  loginErrorUrl,
  OAuthErrorCode,
  OAuthFlowError,
} from "@/lib/providerAuth";

const log = createLogger("oauth-callback");

/** Every outcome clears the single-use nonce cookie and the Logto flow cookie. */
function finish(res: NextResponse) {
  res.cookies.delete({ name: OAUTH_NONCE_COOKIE, path: OAUTH_NONCE_COOKIE_PATH });
  res.cookies.delete({ name: LOGTO_FLOW_COOKIE, path: OAUTH_NONCE_COOKIE_PATH });
  return res;
}

function dashboardResult(status: "connected" | "error", service: string, code?: OAuthErrorCode) {
  const url = new URL("/dashboard", appUrl());
  url.searchParams.set("connection", status);
  url.searchParams.set("service", service);
  if (code) url.searchParams.set("code", code);
  return finish(NextResponse.redirect(url));
}

/** Validates the state token; returns null when it is missing, forged, expired or inconsistent. */
async function readState(token: string | null, service: ServiceId | null): Promise<OAuthState | null> {
  if (!token || !service) return null;
  try {
    const state = await verifyOAuthState(token);
    if (state.service !== service || !OAUTH_INTENTS.includes(state.intent)) return null;
    if (state.intent === "connect" && !state.userId) return null;
    return state;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  const { service: rawService } = await params;
  const service = SERVICES.includes(rawService as ServiceId) ? (rawService as ServiceId) : null;
  const searchParams = req.nextUrl.searchParams;
  const state = await readState(searchParams.get("state"), service);

  // Connect flows return to the dashboard; logged-out flows return to the login page.
  const fail = (code: OAuthErrorCode) =>
    state?.intent === "connect"
      ? dashboardResult("error", service ?? "", code)
      : finish(NextResponse.redirect(loginErrorUrl(code)));

  try {
    // A silent Logto check that found no session is expected: send the user to the form without an error.
    if (service === "LOGTO" && state?.intent === "login" && isSilentLoginError(searchParams.get("error"))) {
      return finish(NextResponse.redirect(new URL("/login?silent=failed", appUrl())));
    }
    // Provider error text is deliberately neither logged nor forwarded.
    if (searchParams.get("error")) throw new OAuthFlowError("denied");
    if (!service || !state) throw new OAuthFlowError("stateInvalid");

    // Bind the flow to the browser that started it.
    const nonce = req.cookies.get(OAUTH_NONCE_COOKIE)?.value;
    if (!nonce || !nonceMatches(nonce, state.nonceHash)) throw new OAuthFlowError("stateInvalid");

    // Bind the flow to the session that started it: connect needs the same user, login/register must be logged out.
    const sessionUser = await getCurrentUser();
    if (state.intent === "connect") {
      if (!sessionUser || sessionUser.id !== state.userId) throw new OAuthFlowError("stateInvalid");
    } else if (sessionUser) {
      throw new OAuthFlowError("stateInvalid");
    }

    const code = searchParams.get("code");
    if (!code) throw new OAuthFlowError("generic");

    let userId: string;
    if (service === "LOGTO") {
      const flowToken = req.cookies.get(LOGTO_FLOW_COOKIE)?.value;
      if (!flowToken) throw new OAuthFlowError("stateInvalid");
      const flow = await verifyLogtoFlowToken(flowToken).catch(() => {
        throw new OAuthFlowError("stateInvalid");
      });
      userId = await completeLogtoFlow({ code, flow, intent: state.intent, userId: state.userId });
    } else {
      userId = await completeOAuthFlow({
        service,
        code,
        codeVerifier: state.codeVerifier,
        intent: state.intent,
        userId: state.userId,
      });
    }

    if (state.intent === "connect") return dashboardResult("connected", service);

    await setSessionCookie(userId);
    return finish(NextResponse.redirect(new URL("/dashboard", appUrl())));
  } catch (err) {
    if (err instanceof OAuthFlowError) {
      log.warn("oauth callback rejected", { service: service ?? "", reason: err.code });
      return fail(err.code);
    }
    // Log only the message: the error object may carry provider response bodies with tokens.
    log.error("oauth callback failed", { service: service ?? "", error: (err as Error).message });
    return fail("generic");
  }
}
