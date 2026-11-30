/**
 * The external username to import as the local displayName when a service is connected,
 * or null when nothing should be written. Only a blank displayName is ever filled; an
 * existing one is never overwritten. A numeric id fallback (AniLiberty without a login or
 * nickname) is not a name, so it is skipped.
 */
export function importableDisplayName(
  currentDisplayName: string | null | undefined,
  profile: { externalUserId: string; externalUsername: string | null | undefined }
): string | null {
  if (currentDisplayName?.trim()) return null;
  const name = profile.externalUsername?.trim();
  if (!name || name === profile.externalUserId) return null;
  return name;
}
