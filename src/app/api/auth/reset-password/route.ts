import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiError";
import { passwordSchema } from "@/lib/accountValidation";
import { consumeResetToken } from "@/lib/passwordReset";
import { clientIpFromHeaders, createRateLimiter, ipRateKey } from "@/lib/rateLimit";

const schema = z.object({
  token: z.string().min(1).max(200),
  password: passwordSchema,
});

// Per-process limit (see src/lib/rateLimit.ts).
const ipLimiter = createRateLimiter({ limit: 10, windowMs: 15 * 60_000 });

export async function POST(req: NextRequest) {
  try {
    const decision = ipLimiter.consume(ipRateKey(clientIpFromHeaders((name) => req.headers.get(name))));
    if (!decision.allowed) {
      return NextResponse.json({ error: "rateLimited" }, { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } });
    }

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    const ok = await consumeResetToken(parsed.data.token, parsed.data.password);
    // Unknown, used and expired tokens get the same response.
    if (!ok) return NextResponse.json({ error: "invalidOrExpired" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
