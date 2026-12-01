import { ServiceId } from "@/lib/constants";
import { linkToUser } from "@/lib/providerAuth";
import { getProfile } from "@/lib/providers/aniliberty";

/** Minimum gap between two upstream poll calls for the same user. Faster calls are answered as "pending". */
const POLL_MIN_INTERVAL_MS = 2_000;
const POLL_STALE_AFTER_MS = 60_000;

/** In-memory, per process: the last poll time per user. Entries older than a minute are dropped on each call. */
const lastPollAt = new Map<string, number>();

/** True when the user may poll upstream now; records the attempt when it is allowed. */
export function allowAnilibertyPoll(userId: string, now: number = Date.now()): boolean {
  for (const [id, at] of lastPollAt) {
    if (now - at > POLL_STALE_AFTER_MS) lastPollAt.delete(id);
  }
  const previous = lastPollAt.get(userId);
  if (previous !== undefined && now - previous < POLL_MIN_INTERVAL_MS) return false;
  lastPollAt.set(userId, now);
  return true;
}

/**
 * Fetches the AniLiberty profile for a freshly issued token and links it to the user.
 * The token is stored only in accessToken (no refresh token, no expiry). Throws OAuthFlowError("alreadyLinked")
 * when another user owns the AniLiberty account.
 */
export async function linkAnilibertyAccount(userId: string, token: string): Promise<void> {
  const profile = await getProfile(token);
  const service: ServiceId = "ANILIBERTY";
  await linkToUser(
    userId,
    service,
    { accessToken: token, refreshToken: null, expiresAt: null },
    {
      externalUserId: String(profile.id),
      externalUsername: profile.login ?? profile.nickname ?? String(profile.id),
    }
  );
}
