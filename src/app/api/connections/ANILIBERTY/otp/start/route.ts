import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  ANILIBERTY_OTP_COOKIE,
  ANILIBERTY_OTP_COOKIE_PATH,
  ANILIBERTY_OTP_MAX_AGE,
} from "@/lib/constants";
import { createAnilibertyOtpState } from "@/lib/oauthState";
import { getAnilibertyConfig } from "@/lib/settings";
import { startOtp } from "@/lib/providers/aniliberty";
import { createLogger } from "@/lib/logger";
import { handleApiError } from "@/lib/apiError";

const log = createLogger("aniliberty-otp");

/** AniLiberty's own link page, where the user types the code. */
const LINK_URL = "https://aniliberty.top/auth/otp/link-device";
/** Lower bound so a nearly expired code still leaves the user a usable window. */
const MIN_TTL_SECONDS = 30;

/**
 * Starts a device-code (OTP) link for the signed-in user. The device id never leaves the server:
 * it is kept, with the code, in a signed httpOnly cookie that only the poll route can read.
 */
export async function POST() {
  try {
    const user = await requireUser();
    const config = await getAnilibertyConfig();
    if (!config.enabled) {
      return NextResponse.json({ error: "notEnabled" }, { status: 403 });
    }

    const deviceId = randomUUID();
    let otp;
    try {
      otp = await startOtp(deviceId);
    } catch (err) {
      // Log the message only: the error may carry upstream response bodies.
      log.error("otp start failed", { error: (err as Error).message });
      return NextResponse.json({ error: "generic" }, { status: 502 });
    }

    const ttl = Math.min(
      ANILIBERTY_OTP_MAX_AGE,
      Math.max(MIN_TTL_SECONDS, otp.remainingSeconds ?? ANILIBERTY_OTP_MAX_AGE)
    );
    const token = await createAnilibertyOtpState({ deviceId, code: otp.code, userId: user.id }, ttl);

    const res = NextResponse.json({ code: otp.code, expiresAt: otp.expiresAt, linkUrl: LINK_URL });
    res.cookies.set(ANILIBERTY_OTP_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: ANILIBERTY_OTP_COOKIE_PATH,
      maxAge: ttl,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
