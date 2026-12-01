import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { appUrl } from "@/lib/settings";

export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const RESET_TOKEN_BYTES = 32;

/** A fresh random token, base64url encoded (43 characters, URL-safe). */
export function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString("base64url");
}

/** The only form of a token that is ever stored. Hex SHA-256 (64 characters). */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Reset link for a token. The base URL comes from APP_URL, the same source the OAuth redirect URIs use. */
export function buildResetUrl(token: string, baseUrl: string = appUrl()): string {
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

/**
 * Creates a reset token for a user and returns the raw token once. Earlier unused tokens of
 * the same user are invalidated in the same transaction, so only the newest link works.
 */
export async function createPasswordResetToken(
  userId: string,
  now: Date = new Date()
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateResetToken();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);
  await prisma.$transaction(
    async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: { userId, tokenHash: hashResetToken(token), expiresAt },
      });
    },
    { isolationLevel: "Serializable" }
  );
  return { token, expiresAt };
}

/**
 * Consumes a reset token and sets the user's password. Returns false for unknown, used or
 * expired tokens, all indistinguishable to the caller. The bcrypt hash is computed before the
 * transaction so the token is not spent when the password itself is rejected.
 */
export async function consumeResetToken(
  token: string,
  newPassword: string,
  now: Date = new Date()
): Promise<boolean> {
  const passwordHash = await hashPassword(newPassword);
  const tokenHash = hashResetToken(token);

  return prisma.$transaction(
    async (tx) => {
      const row = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, usedAt: true, expiresAt: true },
      });
      if (!row || row.usedAt !== null || row.expiresAt.getTime() <= now.getTime()) return false;

      // Conditional update: only one request can flip usedAt from null, even under concurrency.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return false;

      // passwordChangedAt revokes sessions issued before this change (see src/lib/sessionFreshness.ts).
      await tx.user.update({ where: { id: row.userId }, data: { passwordHash, passwordChangedAt: now } });
      await tx.passwordResetToken.updateMany({
        where: { userId: row.userId, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    },
    { isolationLevel: "Serializable" }
  );
}
