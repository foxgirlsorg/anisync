import { MediaKind } from "@/lib/constants";

/** Canonical list status, matching AniList's MediaListStatus enum exactly
 * (chosen as the universal set because it's the only one of the three that
 * already distinguishes REPEATING from CURRENT/COMPLETED). */
export type CanonicalStatus = "CURRENT" | "PLANNING" | "COMPLETED" | "DROPPED" | "PAUSED" | "REPEATING";

export type NormalizedEntry = {
  malId: number;
  mediaKind: MediaKind;
  title: string;
  status: CanonicalStatus;
  /** 0-10 universal scale, 0 = unrated */
  score: number;
  progress: number; // episodes / chapters
  progressVolumes: number | null; // manga volumes only
  repeatCount: number;
  priority: number; // 0 low, 1 normal, 2 high
  startDate: string | null; // YYYY-MM-DD
  finishDate: string | null; // YYYY-MM-DD
  notes: string | null;
  customLists: string[];
  /** Only set by AniLiberty sources, where ratings are opt-in. `false` = the score was not read,
   * so the engine must neither write nor diff it for this entry. Undefined means the score is known. */
  scoreKnown?: boolean;
  /** Only set by AniLiberty sources, where watched history is read per run. `false` = the progress was not
   * read (or is not trustworthy), so the engine must neither write nor diff it for this entry. Undefined means known. */
  progressKnown?: boolean;
};

export type OAuthCredentials = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
};

export type ExternalProfile = {
  externalUserId: string;
  externalUsername: string;
  /** AniList only: needed to convert universal scores into the account's display format. */
  scoreFormat?: string;
};

export type ApplyResult = "created" | "updated" | "skipped";

/**
 * A title that was not synced. `malId` is absent for source-side skips (e.g. an AniLiberty
 * release with no MAL/Shikimori id), where only `externalRef` (e.g. "aniliberty:123") is known.
 */
export type SkippedEntry = { malId?: number; title?: string; reason: string; externalRef?: string };
