import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifyPassword, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { clientIpFromHeaders, createRateLimiter, ipRateKey } from "@/lib/rateLimit";

const schema = z.object({ email: z.string().email(), password: z.string() });

// bcrypt hash of a random string; compared against when no real hash exists so
// that unknown emails and provider-only accounts take the same time as a real check.
// Per-process limit (see src/lib/rateLimit.ts).
const ipLimiter = createRateLimiter({ limit: 10, windowMs: 15 * 60_000 });

const DUMMY_HASH = "$2b$12$8Vd7pw4nIDIKtLUILn9Cze1wXywsm70XeEICqvb/7yGpHRDH1aJO6";

export async function POST(req: NextRequest) {
  try {
    const decision = ipLimiter.consume(ipRateKey(clientIpFromHeaders((name) => req.headers.get(name))));
    if (!decision.allowed) {
      return NextResponse.json({ error: "rateLimited" }, { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } });
    }
    const body = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    const passwordOk = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
    // Provider-only accounts (no passwordHash) get the same 401 as a wrong password.
    if (!user || !user.passwordHash || !passwordOk) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    await setSessionCookie(user.id);
    return NextResponse.json({ id: user.id, email: user.email, isAdmin: user.isAdmin });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
