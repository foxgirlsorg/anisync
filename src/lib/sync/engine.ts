import { prisma } from "@/lib/db";
import { isSyncService, ServiceId, RatingRoundMode } from "@/lib/constants";
import { getFreshAccessToken } from "@/lib/providers/connection";
import { getShikimoriCredentials } from "@/lib/settings";
import { createLogger } from "@/lib/logger";
import { universalToTenPointInt, universalToAnilistScore } from "@/lib/scoreConvert";
import type { NormalizedEntry, SkippedEntry } from "@/lib/providers/types";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";
import {
  AnilibertyAuthError,
  addToCollections,
  deleteRating,
  getCollectionRead,
  getRating,
  getReleaseEpisodes,
  getWatchedEpisodeIds,
  getWatchedHistory,
  markEpisodesWatched,
  removeFromCollections,
  setRating,
  type CollectionEntry,
} from "@/lib/providers/aniliberty";
import { loadCatalogIndex, type CatalogIndex } from "@/lib/providers/anilibertyIndex";
import {
  buildAnilibertySourceEntries,
  chunkItems,
  destinationErrorReason,
  destructiveBlockReason,
  effectiveDestination,
  episodesToMark,
  planAnilibertyWrite,
  ratingReadAllowed,
  ratingReadPlan,
  releasesToRemove,
  SOURCE_RATING_FETCH_LIMIT,
  targetForMal,
  unknownRowSkips,
  withSourceSkipped,
  writeFieldsFor,
  type AnilibertyWritePlan,
} from "@/lib/sync/rules";
import type { SyncDestinationConfig, ServiceConnection } from "@/generated/prisma";

const log = createLogger("sync");

/**
 * A "running" SyncRun younger than this blocks a new run for the same user. Older ones are
 * treated as dead (the process crashed before finishing) and no longer block anything.
 */
export const ACTIVE_RUN_WINDOW_MS = 30 * 60 * 1000;

/** Maximum skipped entries stored per destination result. The true count still goes to `skipped`. */
export const MAX_STORED_SKIPPED_ENTRIES = 500;

/** Earliest `startedAt` a "running" run may have and still count as active at `now`. */
export function activeRunWindowStart(now: Date): Date {
  return new Date(now.getTime() - ACTIVE_RUN_WINDOW_MS);
}

/** Keeps at most `limit` entries, in their original order. */
export function capSkippedEntries<T>(entries: T[], limit: number = MAX_STORED_SKIPPED_ENTRIES): T[] {
  return entries.length > limit ? entries.slice(0, limit) : entries;
}

/** Thrown by runSync when the user already has an active run. Routes map it to HTTP 409. */
export class SyncAlreadyRunningError extends Error {
  constructor() {
    super("A sync is already running for this account. Wait for it to finish before starting another.");
    this.name = "SyncAlreadyRunningError";
  }
}

type DestinationResult = {
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  skippedEntries: SkippedEntry[];
};

/** Fields shared by all three destinations' write-field option objects that
 * don't need provider-specific conversion to compare (score is handled
 * separately by the caller, since MAL/Shikimori's native scale and
 * AniList's account-specific scoreFormat need different target values). */
type DiffFields = Partial<{
  status: boolean;
  progress: boolean;
  notes: boolean;
  rewatches: boolean;
  priority: boolean;
  startDate: boolean;
  finishDate: boolean;
  customLists: boolean;
}>;

/**
 * Which fields differ between `desired` (from the source list) and
 * `existing` (the destination's current entry) among the ones this
 * destination is configured to sync — an empty array means the entry is
 * already up to date and the write call can be skipped entirely.
 *
 * `notes` and `customLists` are deliberately NOT compared here: they're
 * lossy, non-corresponding text/tags across services (MAL tags vs AniList
 * custom lists vs Shikimori's plain text field don't match syntactically
 * even when conceptually "the same"), so comparing them would report a
 * difference on nearly every entry, every run, defeating the point of
 * diffing at all. They still get included in the actual write whenever a
 * write happens for another reason — they just don't gate it on their own.
 */
function diffFields(desired: NormalizedEntry, existing: NormalizedEntry, fields: DiffFields): string[] {
  const diffs: string[] = [];
  if (fields.status && desired.status !== existing.status) diffs.push("status");
  if (fields.progress) {
    if (desired.progress !== existing.progress) diffs.push("progress");
    if (desired.mediaKind === "MANGA" && (desired.progressVolumes ?? 0) !== (existing.progressVolumes ?? 0)) {
      diffs.push("progressVolumes");
    }
  }
  if (fields.rewatches && desired.repeatCount !== existing.repeatCount) diffs.push("rewatches");
  if (fields.priority && desired.priority !== existing.priority) diffs.push("priority");
  if (fields.startDate && desired.startDate !== existing.startDate) diffs.push("startDate");
  if (fields.finishDate && desired.finishDate !== existing.finishDate) diffs.push("finishDate");
  return diffs;
}

/** `incomplete` is set when the source read was partial; destructive passes are then not run. */
type SourceFetch = { entries: NormalizedEntry[]; sourceSkipped: SkippedEntry[]; incomplete?: boolean };

async function fetchSourceEntries(service: ServiceId, conn: ServiceConnection, destinations: SyncDestinationConfig[]): Promise<SourceFetch> {
  if (service === "ANILIBERTY") return fetchAnilibertySource(conn, destinations);
  const token = await getFreshAccessToken(conn.userId, service);
  if (service === "MAL") {
    const [anime, manga] = await Promise.all([mal.fetchAnimeList(token), mal.fetchMangaList(token)]);
    return { entries: [...anime, ...manga], sourceSkipped: [] };
  }
  if (service === "ANILIST") {
    const userId = Number(conn.externalUserId);
    const [anime, manga] = await Promise.all([anilist.fetchAnimeList(token, userId), anilist.fetchMangaList(token, userId)]);
    return { entries: [...anime, ...manga], sourceSkipped: [] };
  }
  const creds = await getShikimoriCredentials();
  if (!creds) throw new Error("Shikimori credentials are not configured");
  const [anime, manga] = await Promise.all([
    shikimori.fetchAnimeList(token, conn.externalUserId!, creds.appName),
    shikimori.fetchMangaList(token, conn.externalUserId!, creds.appName),
  ]);
  return { entries: [...anime, ...manga], sourceSkipped: [] };
}

/**
 * Watched-episode progress per release, read once when some anime destination imports progress.
 * A failed read is logged and returns undefined, so progress stays unknown and the run continues.
 */
async function readWatchedProgress(token: string): Promise<Map<number, number> | undefined> {
  try {
    return await getWatchedHistory(token);
  } catch (err) {
    log.warn("watch history read failed, progress left unknown", { error: (err as Error).message });
    return undefined;
  }
}

/**
 * AniLiberty as SOURCE. Collections carry no dates, notes or manga, so those are neutral (effectiveDestination
 * forces the matching destination flags off for the run). Progress is the highest watched episode per
 * release, read once and only when some anime destination imports progress.
 * Ratings are read one release at a time, and only when some destination imports ratings. Above
 * SOURCE_RATING_FETCH_LIMIT they are not read and the run continues with statuses only.
 * Releases that cannot be mapped to a MAL id come back as `sourceSkipped`, never silently dropped.
 */
async function fetchAnilibertySource(conn: ServiceConnection, destinations: SyncDestinationConfig[]): Promise<SourceFetch> {
  const token = await getFreshAccessToken(conn.userId, "ANILIBERTY");
  const [index, read] = await Promise.all([loadCatalogIndex(), getCollectionRead(token)]);
  const collections = read.entries;
  const unknownSkips = unknownRowSkips(read.unknownRows, index);

  const wantsProgress = destinations.some((d) => d.enabled && d.service !== "ANILIBERTY" && d.importAnime && d.importProgress);
  const progress = wantsProgress ? await readWatchedProgress(token) : undefined;
  const base = buildAnilibertySourceEntries(collections, index, undefined, progress);

  const wantsRatings = destinations.some((d) => d.enabled && d.service !== "ANILIBERTY" && d.importAnime && d.importRatings);
  const plan = ratingReadPlan(base.entries.length, wantsRatings);
  if (plan.tooMany) {
    log.warn("too many AniLiberty ratings to read, syncing statuses only", {
      releases: base.entries.length,
      limit: SOURCE_RATING_FETCH_LIMIT,
    });
  }
  let scores: Map<number, number | null> | undefined;
  if (plan.read) {
    scores = new Map();
    for (const entry of base.entries) {
      const releaseId = base.releaseIdByMal.get(entry.malId)!;
      try {
        scores.set(releaseId, await getRating(token, releaseId));
      } catch (err) {
        if (err instanceof AnilibertyAuthError) throw err;
        // Left unknown: the engine will neither write nor diff this entry's score.
        log.warn("rating read failed, score left unknown", { releaseId, error: (err as Error).message });
      }
    }
  }

  const built = scores ? buildAnilibertySourceEntries(collections, index, scores, progress) : base;
  return {
    entries: built.entries,
    sourceSkipped: [...built.skipped, ...unknownSkips],
    // Rows that were not read mean the list is partial, so removals based on it are unsafe.
    incomplete: read.unknownRows.length > 0,
  };
}

function filterForDestination(entries: NormalizedEntry[], dest: SyncDestinationConfig): NormalizedEntry[] {
  return entries.filter((e) => (e.mediaKind === "ANIME" ? dest.importAnime : dest.importManga));
}

async function applyToMal(entries: NormalizedEntry[], conn: ServiceConnection, dest: SyncDestinationConfig): Promise<DestinationResult> {
  const token = await getFreshAccessToken(conn.userId, "MAL");
  const [existingAnime, existingManga] = await Promise.all([mal.fetchAnimeList(token), mal.fetchMangaList(token)]);
  const existingByKey = new Map([...existingAnime, ...existingManga].map((e) => [`${e.mediaKind}:${e.malId}`, e]));

  const result: DestinationResult = { created: 0, updated: 0, unchanged: 0, skipped: 0, skippedEntries: [] };
  const writeFields = {
    status: dest.importStatus,
    progress: dest.importProgress,
    score: dest.importRatings,
    ratingRoundMode: dest.ratingRoundMode as RatingRoundMode,
    notes: dest.importNotes,
    startDate: dest.importStartDate,
    finishDate: dest.importFinishDate,
    rewatches: dest.importRewatches,
    priority: dest.importPriority,
    customLists: dest.importCustomLists,
  };
  for (const entry of entries) {
    const fields = writeFieldsFor(entry, writeFields);
    const existing = existingByKey.get(`${entry.mediaKind}:${entry.malId}`);
    let diffs: string[] = [];
    if (existing) {
      const scoreTarget = fields.score ? universalToTenPointInt(entry.score, fields.ratingRoundMode) : null;
      if (scoreTarget != null && scoreTarget !== Math.round(existing.score)) diffs.push("score");
      diffs = diffs.concat(diffFields(entry, existing, fields));
      if (diffs.length === 0) {
        result.unchanged++;
        continue;
      }
    }
    try {
      log.info(existing ? "updating entry" : "creating entry", {
        destination: "MAL",
        malId: entry.malId,
        title: entry.title,
        diffs: existing ? diffs : undefined,
      });
      await mal.upsertEntry(token, entry, fields);
      if (existing) result.updated++;
      else result.created++;
    } catch (err) {
      log.error("write failed", { destination: "MAL", malId: entry.malId, title: entry.title, error: (err as Error).message });
      result.skipped++;
      result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason: (err as Error).message });
    }
  }

  if (dest.destructive) {
    const sourceIds = new Set(entries.map((e) => `${e.mediaKind}:${e.malId}`));
    for (const existing of [...existingAnime, ...existingManga]) {
      const key = `${existing.mediaKind}:${existing.malId}`;
      if (sourceIds.has(key)) continue;
      const kindEnabled = existing.mediaKind === "ANIME" ? dest.importAnime : dest.importManga;
      if (!kindEnabled) continue;
      try {
        await mal.deleteEntry(token, existing.mediaKind, existing.malId);
      } catch {
        // best-effort; leaving a stale entry is safer than crashing the whole run
      }
    }
  }

  return result;
}

async function applyToAnilist(
  entries: NormalizedEntry[],
  conn: ServiceConnection,
  dest: SyncDestinationConfig
): Promise<DestinationResult> {
  const token = await getFreshAccessToken(conn.userId, "ANILIST");
  const userId = Number(conn.externalUserId);
  // Recorded on the connection when it was linked (see getProfile in the
  // connect callback); needed because AniList's `score` mutation argument is
  // interpreted in the destination account's own display format.
  const destScoreFormat = (conn.scoreFormat as anilist.AnilistScoreFormat | null) ?? "POINT_10";

  const animeEntries = entries.filter((e) => e.mediaKind === "ANIME");
  const mangaEntries = entries.filter((e) => e.mediaKind === "MANGA");

  const [animeResult, mangaResult] = await Promise.all([
    dest.importAnime
      ? anilist.fetchAnimeListWithEntryIds(token, userId)
      : Promise.resolve({ entries: [] as NormalizedEntry[], entryIds: new Map<number, number>() }),
    dest.importManga
      ? anilist.fetchMangaListWithEntryIds(token, userId)
      : Promise.resolve({ entries: [] as NormalizedEntry[], entryIds: new Map<number, number>() }),
  ]);
  const existingByKind = {
    ANIME: new Map(animeResult.entries.map((e) => [e.malId, e])),
    MANGA: new Map(mangaResult.entries.map((e) => [e.malId, e])),
  };
  const entryIdsByKind = { ANIME: animeResult.entryIds, MANGA: mangaResult.entryIds };

  const [animeMediaIds, mangaMediaIds] = await Promise.all([
    dest.importAnime ? anilist.resolveMediaIds(token, animeEntries.map((e) => e.malId), "ANIME") : Promise.resolve(new Map<number, number>()),
    dest.importManga ? anilist.resolveMediaIds(token, mangaEntries.map((e) => e.malId), "MANGA") : Promise.resolve(new Map<number, number>()),
  ]);

  const result: DestinationResult = { created: 0, updated: 0, unchanged: 0, skipped: 0, skippedEntries: [] };
  const writeFields = {
    status: dest.importStatus,
    progress: dest.importProgress,
    score: dest.importRatings,
    ratingRoundMode: dest.ratingRoundMode as RatingRoundMode,
    notes: dest.importNotes,
    startDate: dest.importStartDate,
    finishDate: dest.importFinishDate,
    rewatches: dest.importRewatches,
    priority: dest.importPriority,
    customLists: dest.importCustomLists,
  };

  for (const entry of entries) {
    const fields = writeFieldsFor(entry, writeFields);
    const mediaIds = entry.mediaKind === "ANIME" ? animeMediaIds : mangaMediaIds;
    const existing = existingByKind[entry.mediaKind].get(entry.malId);
    const mediaId = mediaIds.get(entry.malId);
    if (!mediaId) {
      result.skipped++;
      result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason: "Not found on AniList" });
      continue;
    }
    let diffs: string[] = [];
    if (existing) {
      const scoreTarget = fields.score
        ? universalToAnilistScore(entry.score, destScoreFormat, fields.ratingRoundMode)
        : null;
      const currentScore = fields.score ? universalToAnilistScore(existing.score, destScoreFormat, "NEAREST") : null;
      if (scoreTarget != null && Math.abs(scoreTarget - currentScore!) > 0.05) diffs.push("score");
      diffs = diffs.concat(diffFields(entry, existing, fields));
      if (diffs.length === 0) {
        result.unchanged++;
        continue;
      }
    }
    try {
      log.info(existing ? "updating entry" : "creating entry", {
        destination: "ANILIST",
        malId: entry.malId,
        title: entry.title,
        diffs: existing ? diffs : undefined,
      });
      await anilist.upsertEntry(token, mediaId, entry, destScoreFormat, fields);
      if (existing) result.updated++;
      else result.created++;
    } catch (err) {
      log.error("write failed", { destination: "ANILIST", malId: entry.malId, title: entry.title, error: (err as Error).message });
      result.skipped++;
      result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason: (err as Error).message });
    }
  }

  if (dest.destructive) {
    const sourceAnimeIds = new Set(animeEntries.map((e) => e.malId));
    const sourceMangaIds = new Set(mangaEntries.map((e) => e.malId));
    for (const [malId, entryId] of entryIdsByKind.ANIME) {
      if (!sourceAnimeIds.has(malId)) {
        try {
          await anilist.deleteEntryByMediaId(token, entryId);
        } catch {
          // best-effort
        }
      }
    }
    for (const [malId, entryId] of entryIdsByKind.MANGA) {
      if (!sourceMangaIds.has(malId)) {
        try {
          await anilist.deleteEntryByMediaId(token, entryId);
        } catch {
          // best-effort
        }
      }
    }
  }

  return result;
}

async function applyToShikimori(
  entries: NormalizedEntry[],
  conn: ServiceConnection,
  dest: SyncDestinationConfig
): Promise<DestinationResult> {
  const creds = await getShikimoriCredentials();
  if (!creds) throw new Error("Shikimori credentials are not configured");
  const token = await getFreshAccessToken(conn.userId, "SHIKIMORI");
  // One paginated GraphQL fetch per media kind gives us both the normalized
  // entries AND the rate id we need for updates/deletes — fetching it twice
  // (as an earlier version of this did) doubled Shikimori API calls per
  // sync, which its 90-req/min rate limit does not have room for.
  const [animeResult, mangaResult] = await Promise.all([
    dest.importAnime
      ? shikimori.fetchAnimeListWithRateIds(token, conn.externalUserId!, creds.appName)
      : Promise.resolve({ entries: [], rateIds: new Map<number, string>() }),
    dest.importManga
      ? shikimori.fetchMangaListWithRateIds(token, conn.externalUserId!, creds.appName)
      : Promise.resolve({ entries: [], rateIds: new Map<number, string>() }),
  ]);
  const existingByKind = {
    ANIME: new Map(animeResult.entries.map((e) => [e.malId, e])),
    MANGA: new Map(mangaResult.entries.map((e) => [e.malId, e])),
  };
  const rateIdByKind = { ANIME: animeResult.rateIds, MANGA: mangaResult.rateIds };

  const result: DestinationResult = { created: 0, updated: 0, unchanged: 0, skipped: 0, skippedEntries: [] };
  const writeFields = {
    status: dest.importStatus,
    progress: dest.importProgress,
    score: dest.importRatings,
    ratingRoundMode: dest.ratingRoundMode as RatingRoundMode,
    notes: dest.importNotes,
    rewatches: dest.importRewatches,
  };

  for (const entry of entries) {
    const fields = writeFieldsFor(entry, writeFields);
    const existingMap = existingByKind[entry.mediaKind];
    const rateIdMap = rateIdByKind[entry.mediaKind];
    const existing = existingMap.get(entry.malId);
    let diffs: string[] = [];
    if (existing) {
      const scoreTarget = fields.score ? universalToTenPointInt(entry.score, fields.ratingRoundMode) : null;
      if (scoreTarget != null && scoreTarget !== Math.round(existing.score)) diffs.push("score");
      diffs = diffs.concat(diffFields(entry, existing, fields));
      if (diffs.length === 0) {
        result.unchanged++;
        continue;
      }
    }
    try {
      if (existing) {
        log.info("updating entry", { destination: "SHIKIMORI", malId: entry.malId, title: entry.title, diffs });
        await shikimori.updateEntry(token, creds.appName, rateIdMap.get(entry.malId)!, entry, fields);
        result.updated++;
      } else {
        const targetId = await shikimori.resolveShikimoriId(token, creds.appName, entry.malId, entry.mediaKind);
        if (!targetId) {
          result.skipped++;
          result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason: "Not found on Shikimori" });
          continue;
        }
        log.info("creating entry", { destination: "SHIKIMORI", malId: entry.malId, title: entry.title });
        await shikimori.createEntry(token, creds.appName, conn.externalUserId!, targetId, entry, fields);
        result.created++;
      }
    } catch (err) {
      log.error("write failed", { destination: "SHIKIMORI", malId: entry.malId, title: entry.title, error: (err as Error).message });
      result.skipped++;
      result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason: (err as Error).message });
    }
  }

  if (dest.destructive) {
    const sourceIds = { ANIME: new Set(entries.filter((e) => e.mediaKind === "ANIME").map((e) => e.malId)), MANGA: new Set(entries.filter((e) => e.mediaKind === "MANGA").map((e) => e.malId)) };
    for (const kind of ["ANIME", "MANGA"] as const) {
      for (const [malId] of existingByKind[kind]) {
        if (sourceIds[kind].has(malId)) continue;
        const rateId = rateIdByKind[kind].get(malId);
        if (!rateId) continue;
        try {
          await shikimori.deleteEntry(token, creds.appName, rateId);
        } catch {
          // best-effort
        }
      }
    }
  }

  return result;
}

/**
 * AniLiberty as DESTINATION. Anime only (manga is forced off by effectiveDestination).
 * Status is synced; the score only when importRatings is on; progress only when importProgress is on.
 * Progress marks every episode up to the entry's progress as watched and never un-watches one.
 * Current ratings and episode lists are read only for releases already in the user's collections,
 * each kind of read capped at SOURCE_RATING_FETCH_LIMIT per run.
 * Failures are contained: whatever was written before an error keeps its counts, and only the
 * entries whose writes did not complete are marked skipped.
 */
async function applyToAniliberty(entries: NormalizedEntry[], conn: ServiceConnection, dest: SyncDestinationConfig): Promise<DestinationResult> {
  const token = await getFreshAccessToken(conn.userId, "ANILIBERTY");
  const index: CatalogIndex = await loadCatalogIndex();
  const current: CollectionEntry[] = (await getCollectionRead(token)).entries;
  const currentByRelease = new Map(current.map((c) => [c.releaseId, c.type]));

  const result: DestinationResult = { created: 0, updated: 0, unchanged: 0, skipped: 0, skippedEntries: [] };
  const skip = (entry: NormalizedEntry, reason: string) => {
    result.skipped++;
    result.skippedEntries.push({ malId: entry.malId, title: entry.title, reason });
  };
  const writeFields = {
    status: dest.importStatus,
    score: dest.importRatings,
    progress: dest.importProgress,
    ratingRoundMode: dest.ratingRoundMode as RatingRoundMode,
  };

  /** `progressIds` are the episodes to mark watched after the collection writes. */
  type Pending = {
    entry: NormalizedEntry;
    releaseId: number;
    plan: Exclude<AnilibertyWritePlan, { kind: "unchanged" }>;
    progressIds: string[];
  };
  const pending: Pending[] = [];
  let ratingReads = 0;
  let ratingCapLogged = false;
  let progressReads = 0;
  let progressCapLogged = false;
  // The account-wide watched set is read at most once, and only when an entry needs it.
  // `undefined` = not read yet, `null` = the read failed (progress is left untouched for this run).
  let watchedIds: Set<string> | null | undefined;

  // Pass 1: decide per entry. Current ratings are read lazily, and only up to the cap.
  for (const entry of entries) {
    if (entry.mediaKind !== "ANIME") continue; // AniLiberty is anime-only
    const target = targetForMal(index, entry.malId);
    if (target.kind === "skip") {
      skip(entry, target.reason);
      continue;
    }
    const fields = writeFieldsFor(entry, writeFields);
    let scoreTarget = fields.score ? universalToTenPointInt(entry.score, fields.ratingRoundMode) : undefined;
    const existingType = currentByRelease.get(target.releaseId);

    let currentScore: number | null | undefined;
    if (existingType && scoreTarget !== undefined) {
      if (!ratingReadAllowed(ratingReads)) {
        // Over the cap: this entry's score is left untouched, its status is still synced.
        if (!ratingCapLogged) {
          log.warn("rating read limit reached, leaving remaining scores untouched", { destination: "ANILIBERTY", limit: SOURCE_RATING_FETCH_LIMIT });
          ratingCapLogged = true;
        }
        scoreTarget = undefined;
      } else {
        ratingReads++;
        try {
          currentScore = await getRating(token, target.releaseId);
        } catch (err) {
          if (err instanceof AnilibertyAuthError) throw err; // nothing has been written yet
          skip(entry, `Could not read the current AniLiberty rating: ${(err as Error).message}`);
          continue;
        }
      }
    }

    // Progress: only when the source progress is known and above zero. Episodes already watched are skipped,
    // so an entry that is up to date produces no progress write.
    let progressIds: string[] = [];
    if (fields.progress && entry.progress > 0) {
      if (watchedIds === undefined) {
        try {
          watchedIds = await getWatchedEpisodeIds(token);
        } catch (err) {
          if (err instanceof AnilibertyAuthError) throw err; // nothing has been written yet
          watchedIds = null;
          log.warn("watched episodes read failed, progress left untouched", { destination: "ANILIBERTY", error: (err as Error).message });
        }
      }
      if (watchedIds) {
        if (!ratingReadAllowed(progressReads)) {
          // Over the cap: this entry's progress is left untouched, its status is still synced.
          if (!progressCapLogged) {
            log.warn("episode read limit reached, leaving remaining progress untouched", { destination: "ANILIBERTY", limit: SOURCE_RATING_FETCH_LIMIT });
            progressCapLogged = true;
          }
        } else {
          progressReads++;
          try {
            const episodes = await getReleaseEpisodes(token, target.releaseId);
            progressIds = episodesToMark(episodes, watchedIds, entry.progress);
          } catch (err) {
            if (err instanceof AnilibertyAuthError) throw err; // nothing has been written yet
            skip(entry, `Could not read the AniLiberty episode list: ${(err as Error).message}`);
            continue;
          }
        }
      }
    }

    const plan = planAnilibertyWrite({
      desiredStatus: entry.status,
      existingType,
      writeStatus: fields.status,
      scoreTarget,
      currentScore,
    });
    if (plan.kind === "unchanged" && progressIds.length === 0) {
      result.unchanged++;
      continue;
    }
    const creating = plan.kind === "create";
    const diffs: string[] = [];
    if (plan.kind !== "unchanged") {
      if (plan.collectionType) diffs.push("status");
      if (plan.rating) diffs.push("score");
    }
    if (progressIds.length > 0) diffs.push("progress");
    log.info(creating ? "creating entry" : "updating entry", {
      destination: "ANILIBERTY",
      malId: entry.malId,
      title: entry.title,
      diffs: creating ? undefined : diffs,
    });
    // An unchanged collection entry that still needs episodes marked is an update.
    const writePlan: Pending["plan"] = plan.kind === "unchanged" ? { kind: "update" } : plan;
    pending.push({ entry, releaseId: target.releaseId, plan: writePlan, progressIds });
  }

  // Pass 2: collection writes in batches, then ratings one release at a time. Each step is contained:
  // a failure marks only the entries it affects, and an auth failure stops the remaining steps
  // (they would fail the same way) without discarding what was already written.
  const failures = new Map<Pending, string>();
  let halted: string | null = null;
  const statusWrites = pending.filter((p) => p.plan.collectionType);
  for (const batch of chunkItems(statusWrites, 100)) {
    if (halted) {
      for (const p of batch) failures.set(p, halted);
      continue;
    }
    try {
      await addToCollections(
        token,
        batch.map((p) => ({ releaseId: p.releaseId, type: p.plan.collectionType! }))
      );
    } catch (err) {
      const reason = destinationErrorReason(err);
      for (const p of batch) failures.set(p, reason);
      if (err instanceof AnilibertyAuthError) halted = reason;
      else log.error("collection write failed", { destination: "ANILIBERTY", count: batch.length, error: (err as Error).message });
    }
  }
  for (const p of pending) {
    if (!p.plan.rating || failures.has(p)) continue;
    if (halted) {
      failures.set(p, halted);
      continue;
    }
    try {
      if ("set" in p.plan.rating) await setRating(token, p.releaseId, p.plan.rating.set);
      else await deleteRating(token, p.releaseId);
    } catch (err) {
      if (err instanceof AnilibertyAuthError) {
        halted = destinationErrorReason(err);
        failures.set(p, halted);
      } else {
        failures.set(p, `Rating write failed: ${(err as Error).message}`);
      }
    }
  }

  // Progress after the collection and rating writes. Only watched flags are added; nothing is un-watched.
  for (const p of pending) {
    if (p.progressIds.length === 0 || failures.has(p)) continue;
    if (halted) {
      failures.set(p, halted);
      continue;
    }
    try {
      await markEpisodesWatched(token, p.progressIds);
    } catch (err) {
      if (err instanceof AnilibertyAuthError) {
        halted = destinationErrorReason(err);
        failures.set(p, halted);
      } else {
        failures.set(p, `Progress write failed: ${(err as Error).message}`);
      }
    }
  }

  for (const p of pending) {
    const failure = failures.get(p);
    if (failure) {
      log.error("write failed", { destination: "ANILIBERTY", malId: p.entry.malId, title: p.entry.title, error: failure });
      skip(p.entry, failure);
    } else if (p.plan.kind === "update") {
      result.updated++;
    } else {
      result.created++;
    }
  }

  // Destructive: remove releases the index maps to a MAL id that is not in the source.
  if (dest.destructive && dest.importAnime && !halted) {
    const keepMalIds = new Set(entries.map((e) => e.malId));
    const removeIds = releasesToRemove(current, index, keepMalIds);
    for (const batch of chunkItems(removeIds, 100)) {
      try {
        await removeFromCollections(token, batch);
      } catch (err) {
        log.warn("destructive removal failed", { destination: "ANILIBERTY", count: batch.length, error: (err as Error).message });
        if (err instanceof AnilibertyAuthError) break;
      }
    }
  }

  return result;
}

export async function runSync(userId: string, trigger: "manual" | "scheduled") {
  const config = await prisma.syncConfig.findUnique({ where: { userId }, include: { destinations: true } });
  if (!config?.sourceService) throw new Error("No source configured");
  // Identity-only services (Logto) can never be a sync source, even if a stale row says so.
  if (!isSyncService(config.sourceService)) throw new Error("No sync source configured");
  const sourceService = config.sourceService;

  const connections = await prisma.serviceConnection.findMany({ where: { userId } });
  const connByService = new Map(connections.map((c) => [c.service as ServiceId, c]));
  const sourceConn = connByService.get(sourceService);
  if (!sourceConn) throw new Error("Source account is not connected");

  // Check and create in one serializable transaction so two concurrent starts cannot both pass the check.
  // Only this small step is transactional; the sync itself runs outside any transaction.
  const run = await prisma.$transaction(
    async (tx) => {
      const active = await tx.syncRun.findFirst({
        where: { userId, status: "running", startedAt: { gte: activeRunWindowStart(new Date()) } },
        select: { id: true },
      });
      if (active) throw new SyncAlreadyRunningError();
      return tx.syncRun.create({ data: { userId, trigger } });
    },
    { isolationLevel: "Serializable" }
  );
  log.info("run started", { runId: run.id, userId, trigger, source: sourceService });
  try {
    const source = await fetchSourceEntries(sourceService, sourceConn, config.destinations);
    const sourceEntries = source.entries;
    log.info("fetched source list", {
      runId: run.id,
      source: sourceService,
      entries: sourceEntries.length,
      sourceSkipped: source.sourceSkipped.length,
    });

    for (const configured of config.destinations) {
      if (!configured.enabled || configured.service === config.sourceService) continue;
      if (!isSyncService(configured.service)) continue;
      const dest = effectiveDestination(configured, sourceService);
      const destConn = connByService.get(dest.service as ServiceId);
      if (!destConn) {
        log.warn("destination enabled but not connected, skipping", { runId: run.id, destination: dest.service });
        continue;
      }

      const filtered = filterForDestination(sourceEntries, dest);
      // `configured.destructive` (not the effective flag) so that a disabled pass is still logged.
      const blocked = configured.destructive
        ? destructiveBlockReason({ sourceService, sourceCount: filtered.length, sourceIncomplete: source.incomplete === true })
        : null;
      if (blocked) log.warn("destructive pass skipped", { runId: run.id, destination: dest.service, reason: blocked });
      const runDest = blocked ? { ...dest, destructive: false } : dest;
      // Source-side skips (AniLiberty releases with no usable MAL id) are counted once for each
      // destination that runs. AniLiberty only has anime, so they are only counted for anime destinations.
      const sourceSkipped = dest.importAnime ? source.sourceSkipped : [];
      let outcome: DestinationResult;
      try {
        if (dest.service === "MAL") outcome = await applyToMal(filtered, destConn, runDest);
        else if (dest.service === "ANILIST") outcome = await applyToAnilist(filtered, destConn, runDest);
        else if (dest.service === "ANILIBERTY") outcome = await applyToAniliberty(filtered, destConn, runDest);
        else outcome = await applyToShikimori(filtered, destConn, runDest);
        outcome = withSourceSkipped(outcome, sourceSkipped);
      } catch (err) {
        // One destination failing outright (bad token, provider outage)
        // shouldn't take the whole run down with it — record it as fully
        // skipped and keep going with the remaining destinations.
        const reason = destinationErrorReason(err);
        log.error("destination failed", { runId: run.id, destination: dest.service, error: (err as Error).message });
        outcome = withSourceSkipped(
          {
            created: 0,
            updated: 0,
            unchanged: 0,
            skipped: filtered.length,
            skippedEntries: filtered.map((e) => ({ malId: e.malId, title: e.title, reason })),
          },
          sourceSkipped
        );
      }

      log.info("destination finished", {
        runId: run.id,
        destination: dest.service,
        created: outcome.created,
        updated: outcome.updated,
        unchanged: outcome.unchanged,
        skipped: outcome.skipped,
      });

      await prisma.syncRunResult.create({
        data: {
          syncRunId: run.id,
          destinationService: dest.service,
          created: outcome.created,
          updated: outcome.updated,
          unchanged: outcome.unchanged,
          skipped: outcome.skipped,
          skippedEntries: JSON.stringify(capSkippedEntries(outcome.skippedEntries)),
        },
      });
    }

    await prisma.syncRun.update({ where: { id: run.id }, data: { status: "success", finishedAt: new Date() } });
    log.info("run finished", { runId: run.id, status: "success" });
  } catch (err) {
    await prisma.syncRun.update({
      where: { id: run.id },
      data: { status: "error", finishedAt: new Date(), errorMessage: (err as Error).message },
    });
    log.error("run failed", { runId: run.id, error: (err as Error).message });
    throw err;
  }
  return run.id;
}
