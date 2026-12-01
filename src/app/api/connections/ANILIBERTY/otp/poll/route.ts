import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ANILIBERTY_OTP_COOKIE, ANILIBERTY_OTP_COOKIE_PATH } from "@/lib/constants";
import { verifyAnilibertyOtpState } from "@/lib/oauthState";
import { allowAnilibertyPoll, linkAnilibertyAccount } from "@/lib/anilibertyOtp";
import { getAnilibertyConfig } from "@/lib/settings";
import { AnilibertyApiError, pollOtp } from "@/lib/providers/aniliberty";
import { OAuthFlowError } from "@/lib/providerAuth";
import { createLogger } from "@/lib/logger";
import { handleApiError } from "@/lib/apiError";

const log = createLogger("aniliberty-otp");

type PollBody =
  | { status: "pending" }
  | { status: "ok" }
  | { status: "error"; code: "alreadyLinked" | "expired" | "generic" };

/** Every terminal outcome clears the single-use cookie. */
function respond(body: PollBody) {
  const res = NextResponse.json(body);
  if (body.status !== "pending") {
    res.cookies.delete({ name: ANILIBERTY_OTP_COOKIE, path: ANILIBERTY_OTP_COOKIE_PATH });
  }
  return res;
}

/** Checks whether the user has approved the code on aniliberty.top, and links the account when they have. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const config = await getAnilibertyConfig();
    if (!config.enabled) {
      return NextResponse.json({ error: "notEnabled" }, { status: 403 });
    }

    const cookie = req.cookies.get(ANILIBERTY_OTP_COOKIE)?.value;
    if (!cookie) return respond({ status: "error", code: "expired" });

    let state;
    try {
      state = await verifyAnilibertyOtpState(cookie);
    } catch {
      return respond({ status: "error", code: "expired" });
    }
    // A cookie minted for another account is never honoured.
    if (state.userId !== user.id) return respond({ status: "error", code: "expired" });

    if (!allowAnilibertyPoll(user.id)) return NextResponse.json({ status: "pending" });

    let result;
    try {
      result = await pollOtp(state.code, state.deviceId);
    } catch (err) {
      // 404: the code is unknown or expired upstream.
      if (err instanceof AnilibertyApiError && err.status === 404) return respond({ status: "error", code: "expired" });
      log.error("otp poll failed", { error: (err as Error).message });
      return respond({ status: "error", code: "generic" });
    }

    if (result.status === "pending") return NextResponse.json({ status: "pending" });

    try {
      await linkAnilibertyAccount(user.id, result.token);
    } catch (err) {
      if (err instanceof OAuthFlowError && err.code === "alreadyLinked") {
        return respond({ status: "error", code: "alreadyLinked" });
      }
      log.error("aniliberty link failed", { error: (err as Error).message });
      return respond({ status: "error", code: "generic" });
    }
    return respond({ status: "ok" });
  } catch (err) {
    return handleApiError(err);
  }
}
