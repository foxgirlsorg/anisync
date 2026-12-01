import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiError";
import { emailSchema } from "@/lib/accountValidation";
import { createLogger } from "@/lib/logger";
import { clientIpFromHeaders, createRateLimiter, emailRateKey, ipRateKey } from "@/lib/rateLimit";
import { sendPasswordResetForEmail } from "@/lib/forgotPassword";

const log = createLogger("auth");

const schema = z.object({ email: emailSchema });

// Per-process limits (see src/lib/rateLimit.ts). Every request counts against the email bucket,
// whether or not the account exists, so the 429 does not reveal which addresses are registered.
const ipLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60_000 });
const emailLimiter = createRateLimiter({ limit: 3, windowMs: 15 * 60_000 });

const ACCEPTED = { ok: true };

/**
 * Always answers 200 {ok:true} for a well-formed request, whether or not the account exists, has a
 * password, or mail is configured. The work runs after the response is sent, so timing does not
 * reveal which branch ran either.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = clientIpFromHeaders((name) => req.headers.get(name));
    const ipDecision = ipLimiter.consume(ipRateKey(ip));
    if (!ipDecision.allowed) return rateLimited(ipDecision.retryAfterSeconds);

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    const email = parsed.data.email;

    const emailDecision = emailLimiter.consume(emailRateKey(email));
    if (!emailDecision.allowed) return rateLimited(emailDecision.retryAfterSeconds);

    void sendPasswordResetForEmail(email).catch((err: unknown) => {
      // Logged without the address or the token. Mail errors already carry a redacted message.
      log.error("password reset email failed", { error: err instanceof Error ? err.message.slice(0, 300) : "unknown" });
    });

    return NextResponse.json(ACCEPTED);
  } catch (err) {
    return handleApiError(err);
  }
}

function rateLimited(retryAfterSeconds: number) {
  return NextResponse.json({ error: "rateLimited" }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
}
