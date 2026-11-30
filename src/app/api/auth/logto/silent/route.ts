import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SILENT_TRIED_COOKIE, SILENT_TRIED_MAX_AGE } from "@/lib/constants";
import { getLogtoConfig, getLogtoSettings, appUrl } from "@/lib/settings";
import { shouldTrySilentLogin } from "@/lib/logtoCore";
import { handleApiError } from "@/lib/apiError";

/**
 * Starts the silent Logto check (prompt=none). Marks the browser as tried first, so a failed check
 * never repeats. Anything that does not qualify goes back to the login page.
 */
export async function GET(req: NextRequest) {
  try {
    const [config, settings, user] = await Promise.all([getLogtoConfig(), getLogtoSettings(), getCurrentUser()]);
    const allowed = shouldTrySilentLogin({
      configured: config !== null,
      silentEnabled: settings.silentLogin,
      loggedIn: user !== null,
      triedCookie: req.cookies.get(SILENT_TRIED_COOKIE)?.value === "1",
      hasError: false,
      loggedOutParam: false,
    });
    if (!allowed) {
      return NextResponse.redirect(new URL(user ? "/dashboard" : "/login", appUrl()));
    }

    const res = NextResponse.redirect(new URL("/api/connections/LOGTO/authorize?intent=login&prompt=none", appUrl()));
    res.cookies.set(SILENT_TRIED_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SILENT_TRIED_MAX_AGE,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
