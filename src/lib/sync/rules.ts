import type { ServiceId } from "@/lib/constants";
import type { CanonicalStatus, NormalizedEntry, SkippedEntry } from "@/lib/providers/types";
import { AnilibertyAuthError, fromAnilibertyStatus, toAnilibertyStatus, type AnilibertyCollectionType, type CollectionEntry } from "@/lib/providers/aniliberty";
import { resolveByMal, resolveToMal, type CatalogIndex } from "@/lib/providers/anilibertyIndex";

/**
 * Pure sync rules (no database, no network) so they can be unit tested.
 * The engine (./engine.ts) wires these to Prisma and the provider clients.
 */

/** The destination flags the engine reads. Structurally compatible with SyncDestinationConfig. */
export type DestinationFlags = {
  service: string;
  enabled: boolean;
  destructive: boolean;
  importAnime: boolean;
  importManga: boolean;
  importStatus: boolean;
  importProgress: boolean;
  importRatings: boolean;
  ratingRoundMode: string;
  importNotes: boolean;
  importCustomLists: boolean;
  importStartDate: boolean;
  importFinishDate: boolean;
  importRewatches: boolean;
  importPriority: boolean;
};

/** Fields AniLiberty cannot provide (as a source) or store (as a destination). Progress is supported. */
export const ANILIBERTY_UNSUPPORTED_FIELDS = [
  "importNotes",
  "importCustomLists",
  "importStartDate",
  "importFinishDate",
  "importRewatches",
  "importPriority",
] as const;

/** Above this many releases, reading every rating one request at a time is too slow; statuses still sync. */
export const SOURCE_RATING_FETCH_LIMIT = 300;

export const ANILIBERTY_RECONNECT_MESSAGE =
  "AniLiberty rejected the saved login. Reconnect AniLiberty on the Connections page, then run the sync again.";

/**
 * Returns the destination config the engine should actually use for a run.
 *
 * - AniLiberty as SOURCE has no dates, notes, rewatches, priority or custom lists, and no manga.
 *   Those are forced off so that no destination is written with 0/null for them, and existing
 *   values are never part of a diff. Manga is forced off so the destructive pass cannot remove
 *   manga that the source never had. Progress is not forced off: it comes from watched episodes.
 * - AniLiberty as DESTINATION stores anime status, watched episodes and score, so the other
 *   fields are forced off.
 */
export function effectiveDestination<T extends DestinationFlags>(dest: T, sourceService: ServiceId | string): T {
  if (sourceService !== "ANILIBERTY" && dest.service !== "ANILIBERTY") return dest;
  const forced: Partial<Record<keyof DestinationFlags, boolean>> = { importManga: false };
  for (const key of ANILIBERTY_UNSUPPORTED_FIELDS) forced[key] = false;
  // AniLiberty's catalog is small, so "remove what is not in the source" would wipe most of the list
  // on the destination. Destructive is therefore never run when AniLiberty is the source.
  if (sourceService === "ANILIBERTY") forced.destructive = false;
  return { ...dest, ...forced };
}

/**
 * Why a destructive pass must not run for this destination, or null when it may run.
 * A destructive pass deletes whatever the destination has that the source lacks, so it is only
 * safe when the source read was complete and non-empty.
 */
export function destructiveBlockReason(input: { sourceService: string; sourceCount: number; sourceIncomplete: boolean }): string | null {
  if (input.sourceService === "ANILIBERTY") return "AniLiberty is the source; destructive sync is disabled for it";
  if (input.sourceIncomplete) return "the source read was incomplete";
  if (input.sourceCount === 0) return "the source has no entries for this destination";
  return null;
}

/**
 * Per-entry view of the write flags. An AniLiberty source entry whose rating could not be read
 * (`scoreKnown: false`) must never produce a score write, because a 0 would clear the rating
 * on the destination. The same holds for progress (`progressKnown: false`): an unknown progress
 * is never written or diffed.
 */
export function writeFieldsFor<T extends { score?: boolean; progress?: boolean }>(entry: NormalizedEntry, fields: T): T {
  let out = fields;
  if (entry.scoreKnown === false) out = { ...out, score: false };
  if (entry.progressKnown === false && "progress" in out) out = { ...out, progress: false };
  return out;
}

/** Appends source-side skips to a destination result and keeps the counters in step with the list. */
export function withSourceSkipped<T extends { skipped: number; skippedEntries: SkippedEntry[] }>(result: T, sourceSkipped: SkippedEntry[]): T {
  if (sourceSkipped.length === 0) return result;
  return {
    ...result,
    skipped: result.skipped + sourceSkipped.length,
    skippedEntries: [...sourceSkipped, ...result.skippedEntries],
  };
}

/** Reason stored for a destination that failed outright (credentials, outage). */
export function destinationErrorReason(err: unknown): string {
  if (err instanceof AnilibertyAuthError) return ANILIBERTY_RECONNECT_MESSAGE;
  return (err as Error).message;
}

// ---------------------------------------------------------------------------
// AniLiberty as source
// ---------------------------------------------------------------------------

export type AnilibertySourceBuild = {
  entries: NormalizedEntry[];
  skipped: SkippedEntry[];
  /** MAL id -> AniLiberty release id, for the entries that resolved (needed for rating reads). */
  releaseIdByMal: Map<number, number>;
};

/**
 * Turns AniLiberty collection rows into canonical entries keyed by MAL id.
 *
 * - Releases that do not resolve to a MAL id are returned as skipped with a reason; they are never dropped silently.
 * - Several releases resolving to the same MAL id are all skipped as ambiguous (never guessed).
 * - `scores` is the rating map read for this run. `undefined` means ratings were not read at all,
 *   so every entry is `scoreKnown: false`. A release missing from a provided map (its read failed) is also unknown.
 * - `progress` is the highest watched episode per release, read for this run. `undefined` means the history
 *   was not read, so every entry is `progressKnown: false`. A release with no watched episodes is progress 0
 *   and known, except a COMPLETED entry with no history: its progress stays 0 but is unknown, so that
 *   completing a title on AniLiberty never clears an episode count elsewhere.
 *
 * Dates, notes, rewatches, priority and custom lists are set to neutral values, and the engine forces the
 * matching destination flags off for ANILIBERTY sources.
 */
export function buildAnilibertySourceEntries(
  collections: CollectionEntry[],
  index: CatalogIndex,
  scores?: Map<number, number | null>,
  progress?: Map<number, number>
): AnilibertySourceBuild {
  const skipped: SkippedEntry[] = [];
  const byMal = new Map<number, { releaseId: number; type: AnilibertyCollectionType }[]>();

  for (const { releaseId, type } of collections) {
    const externalRef = `aniliberty:${releaseId}`;
    const indexed = index.byRelease.get(releaseId);
    const title = indexed?.name || `AniLiberty release #${releaseId}`;
    const resolution = resolveToMal(index, releaseId);
    if (resolution.kind === "unknown") {
      skipped.push({ title, externalRef, reason: "AniLiberty release is not in the AniLiberty catalog" });
      continue;
    }
    if (resolution.kind === "noId") {
      skipped.push({ title, externalRef, reason: "AniLiberty release has no MAL/Shikimori id" });
      continue;
    }
    const list = byMal.get(resolution.malId) ?? [];
    list.push({ releaseId, type });
    byMal.set(resolution.malId, list);
  }

  const entries: NormalizedEntry[] = [];
  const releaseIdByMal = new Map<number, number>();
  for (const [malId, rows] of byMal) {
    if (rows.length > 1) {
      for (const row of rows) {
        skipped.push({
          malId,
          title: index.byRelease.get(row.releaseId)?.name || `AniLiberty release #${row.releaseId}`,
          externalRef: `aniliberty:${row.releaseId}`,
          reason: `Ambiguous: ${rows.length} AniLiberty releases map to this MAL id`,
        });
      }
      continue;
    }
    const [{ releaseId, type }] = rows;
    releaseIdByMal.set(malId, releaseId);
    // Only a numeric rating is known. An unrated title (null) is unknown, not a 0, so a score of 0 is
    // never written over a rating that came from AniLiberty.
    const rating = scores?.get(releaseId);
    const known = typeof rating === "number";
    const status = fromAnilibertyStatus(type);
    const watched = progress?.get(releaseId);
    entries.push({
      malId,
      mediaKind: "ANIME",
      title: index.byRelease.get(releaseId)?.name || `AniLiberty release #${releaseId}`,
      status,
      score: typeof rating === "number" ? rating : 0,
      scoreKnown: known,
      progress: watched ?? 0,
      progressKnown: progress !== undefined && !(watched === undefined && status === "COMPLETED"),
      progressVolumes: null,
      repeatCount: 0,
      priority: 0,
      startDate: null,
      finishDate: null,
      notes: null,
      customLists: [],
    });
  }

  return { entries, skipped, releaseIdByMal };
}

/** Skips for collection rows whose type this app does not recognise. They were never read, so they stay visible. */
export function unknownRowSkips(rows: { releaseId: number; rawType: string }[], index: CatalogIndex): SkippedEntry[] {
  return rows.map(({ releaseId, rawType }) => ({
    title: index.byRelease.get(releaseId)?.name || `AniLiberty release #${releaseId}`,
    externalRef: `aniliberty:${releaseId}`,
    reason: `AniLiberty collection type "${rawType}" is not recognised; this title was not read`,
  }));
}

/** Whether ratings should be read from AniLiberty for this run, and whether the count is over the cap. */
export function ratingReadPlan(releaseCount: number, anyDestinationWantsRatings: boolean): { read: boolean; tooMany: boolean } {
  if (!anyDestinationWantsRatings) return { read: false, tooMany: false };
  return { read: releaseCount <= SOURCE_RATING_FETCH_LIMIT, tooMany: releaseCount > SOURCE_RATING_FETCH_LIMIT };
}

// ---------------------------------------------------------------------------
// AniLiberty as destination
// ---------------------------------------------------------------------------

/** Whether a destination may read one more current rating (reads are slow, so they are capped). */
export function ratingReadAllowed(readsSoFar: number): boolean {
  return readsSoFar < SOURCE_RATING_FETCH_LIMIT;
}

/**
 * Episode uuids to mark watched so that the release reaches `targetProgress`: every episode with an
 * ordinal up to the target that is not already watched. Never includes episodes above the target, and
 * a release with fewer episodes than the target yields all of them.
 */
export function episodesToMark(episodes: { id: string; ordinal: number }[], watchedIds: ReadonlySet<string>, targetProgress: number): string[] {
  return episodes.filter((e) => e.ordinal <= targetProgress && !watchedIds.has(e.id)).map((e) => e.id);
}

export type AnilibertyTarget = { kind: "ok"; releaseId: number } | { kind: "skip"; reason: string };

/** MAL id -> AniLiberty release. Missing and ambiguous are skipped with a reason, never guessed. */
export function targetForMal(index: CatalogIndex, malId: number): AnilibertyTarget {
  const r = resolveByMal(index, malId);
  if (r.kind === "ok") return { kind: "ok", releaseId: r.releaseId };
  if (r.kind === "ambiguous") return { kind: "skip", reason: `Ambiguous: ${r.count} AniLiberty releases` };
  return { kind: "skip", reason: "Not on AniLiberty" };
}

/**
 * Score the destination should hold, on the 1-10 integer scale.
 * `undefined` = scores are not synced for this entry; `0` = unrated (clear the rating).
 */
export type AnilibertyWritePlan =
  | { kind: "unchanged" }
  | { kind: "create" | "update"; collectionType?: AnilibertyCollectionType; rating?: { set: number } | { clear: true } };

export type AnilibertyWriteInput = {
  desiredStatus: CanonicalStatus;
  existingType: AnilibertyCollectionType | undefined;
  writeStatus: boolean;
  scoreTarget: number | undefined;
  /** Rating read from AniLiberty: a number, null (unrated), or undefined when not read. */
  currentScore: number | null | undefined;
};

/**
 * Decides what to write for one entry. Creates always carry a collection type (the API requires one);
 * for brand-new entries the score is written if known.
 * For existing entries, only the status (when writeStatus) and the rating are compared.
 * Watched episodes are not part of this plan; the engine marks them separately (see episodesToMark).
 */
export function planAnilibertyWrite(input: AnilibertyWriteInput): AnilibertyWritePlan {
  const desired = toAnilibertyStatus(input.desiredStatus);
  if (!input.existingType) {
    const rating = input.scoreTarget !== undefined && input.scoreTarget > 0 ? { set: input.scoreTarget } : undefined;
    return { kind: "create", collectionType: desired, rating };
  }

  const collectionType = input.writeStatus && input.existingType !== desired ? desired : undefined;

  let rating: { set: number } | { clear: true } | undefined;
  if (input.scoreTarget !== undefined && input.currentScore !== undefined) {
    if (input.scoreTarget === 0) {
      if (input.currentScore !== null) rating = { clear: true };
    } else if (input.currentScore !== input.scoreTarget) {
      rating = { set: input.scoreTarget };
    }
  }

  if (!collectionType && !rating) return { kind: "unchanged" };
  return { kind: "update", collectionType, rating };
}

/**
 * Releases to remove on a destructive AniLiberty pass: only releases that the catalog index
 * resolves to a MAL id that is not in the source. Releases the index does not know, or that
 * have no MAL/Shikimori id, are left alone.
 */
export function releasesToRemove(current: CollectionEntry[], index: CatalogIndex, keepMalIds: Set<number>): number[] {
  const out: number[] = [];
  for (const { releaseId } of current) {
    const r = resolveToMal(index, releaseId);
    if (r.kind === "ok" && !keepMalIds.has(r.malId)) out.push(releaseId);
  }
  return out;
}

export function chunkItems<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
