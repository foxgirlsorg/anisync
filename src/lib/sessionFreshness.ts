/**
 * Pure rule for session invalidation after a password change. Sessions are JWTs with no server-side
 * store, so a session is revoked when its issue time (JWT `iat`, whole seconds) is earlier than the
 * user's `passwordChangedAt`. The 1s tolerance covers the seconds truncation of `iat` and a session
 * issued in the same moment as the change, so a fresh login is never rejected by its own change.
 */
export const SESSION_REVOCATION_TOLERANCE_MS = 1000;

export function isSessionRevoked(iatSeconds: number | undefined, passwordChangedAt: Date | null): boolean {
  if (passwordChangedAt === null) return false;
  // A session without a usable iat cannot be proven newer than the change, so it is rejected.
  if (typeof iatSeconds !== "number" || !Number.isFinite(iatSeconds)) return true;
  return iatSeconds * 1000 < passwordChangedAt.getTime() - SESSION_REVOCATION_TOLERANCE_MS;
}
