import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { isSessionRevoked } from "@/lib/sessionFreshness";

const encoder = new TextEncoder();

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET is not set (or too short) in the environment");
  }
  return encoder.encode(secret);
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

type SessionPayload = { sub: string };

export async function createSessionToken(userId: string) {
  return new SignJWT({ sub: userId } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secretKey());
}

export async function setSessionCookie(userId: string) {
  const token = await createSessionToken(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

type ReadSession = { userId: string; iat: number | undefined };

/** The signed session in the cookie, or null when absent or invalid. Does not check revocation. */
async function readSessionFromCookie(): Promise<ReadSession | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (typeof payload.sub !== "string") return null;
    return { userId: payload.sub, iat: typeof payload.iat === "number" ? payload.iat : undefined };
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
  const session = await readSessionFromCookie();
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || isSessionRevoked(session.iat, user.passwordChangedAt)) return null;
  return user;
}

/** The signed-in user's saved locale, or null. Does no database work without a valid session. */
export async function getCurrentUserLocale(): Promise<string | null> {
  const session = await readSessionFromCookie();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { locale: true, passwordChangedAt: true },
  });
  if (!user || isSessionRevoked(session.iat, user.passwordChangedAt)) return null;
  return user.locale ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Not authenticated");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) throw new AuthError("Admin access required");
  return user;
}

export class AuthError extends Error {}
