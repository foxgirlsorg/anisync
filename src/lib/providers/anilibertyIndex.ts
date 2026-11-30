import { createLogger } from "@/lib/logger";
import { getCatalogPage, type CatalogPage, type CatalogRelease } from "@/lib/providers/aniliberty";

/**
 * In-memory index over the AniLiberty catalog, used to map MAL ids to AniLiberty
 * release ids and back. Duplicates are never guessed: a MAL id that maps to more
 * than one release is reported as ambiguous.
 */

const log = createLogger("aniliberty-index");

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Safety cap so a broken pagination response cannot loop forever. */
const MAX_PAGES = 1000;

export type CatalogEntry = { malId: number | null; shikimoriId: number | null; name: string };

export type CatalogIndex = {
  byRelease: Map<number, CatalogEntry>;
  /** MAL id -> release ids whose `mal.id` equals it. */
  byMal: Map<number, number[]>;
  /** Shikimori id -> release ids whose `shikimori.id` equals it (fallback lookup). */
  byShikimori: Map<number, number[]>;
  builtAt: number;
};

export type MalResolution =
  | { kind: "ok"; releaseId: number; via: "mal" | "shikimori" }
  | { kind: "ambiguous"; count: number }
  | { kind: "missing" };

export type ReleaseResolution =
  | { kind: "ok"; malId: number; via: "mal" | "shikimori" }
  | { kind: "noId" }
  | { kind: "unknown" };

function pushUnique(map: Map<number, number[]>, key: number, value: number) {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

/** Pure: builds the index from already-fetched catalog rows. Later duplicates of a release id are ignored. */
export function buildCatalogIndex(releases: CatalogRelease[], builtAt: number = Date.now()): CatalogIndex {
  const byRelease = new Map<number, CatalogEntry>();
  const byMal = new Map<number, number[]>();
  const byShikimori = new Map<number, number[]>();

  for (const r of releases) {
    if (byRelease.has(r.releaseId)) continue;
    byRelease.set(r.releaseId, { malId: r.malId, shikimoriId: r.shikimoriId, name: r.name });
    if (r.malId !== null) pushUnique(byMal, r.malId, r.releaseId);
    if (r.shikimoriId !== null) pushUnique(byShikimori, r.shikimoriId, r.releaseId);
  }

  return { byRelease, byMal, byShikimori, builtAt };
}

function fromIds(ids: number[], via: "mal" | "shikimori"): MalResolution {
  if (ids.length === 1) return { kind: "ok", releaseId: ids[0], via };
  return { kind: "ambiguous", count: ids.length };
}

/**
 * MAL id -> AniLiberty release. Matches `mal.id` first; only when nothing matches
 * does it try `shikimori.id` (flagged via "shikimori"). Several matches are ambiguous.
 */
export function resolveByMal(index: CatalogIndex, malId: number): MalResolution {
  const direct = index.byMal.get(malId);
  if (direct && direct.length > 0) return fromIds(direct, "mal");

  const viaShikimori = index.byShikimori.get(malId);
  if (viaShikimori && viaShikimori.length > 0) return fromIds(viaShikimori, "shikimori");

  return { kind: "missing" };
}

/** AniLiberty release -> MAL id. Uses `mal.id`, falling back to `shikimori.id` (flagged via "shikimori"). */
export function resolveToMal(index: CatalogIndex, releaseId: number): ReleaseResolution {
  const entry = index.byRelease.get(releaseId);
  if (!entry) return { kind: "unknown" };
  if (entry.malId !== null) return { kind: "ok", malId: entry.malId, via: "mal" };
  // UNVERIFIED: assumes shikimori.id equals the MAL id for the same anime.
  if (entry.shikimoriId !== null) return { kind: "ok", malId: entry.shikimoriId, via: "shikimori" };
  return { kind: "noId" };
}

type PageFetcher = (page: number) => Promise<CatalogPage>;

/**
 * Walks the whole catalog and returns every release, or throws. It never returns a partial catalog.
 * - With `total_pages`: fetch pages 1..total_pages. An empty page before the last one is an error.
 * - Without it: a short page is NOT taken as the end (page size can be exact multiples). The catalog
 *   ends at the first EMPTY page after page 1. An empty first page is an error.
 */
export async function collectCatalogReleases(fetchPage: PageFetcher): Promise<CatalogRelease[]> {
  const all: CatalogRelease[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetchPage(page);
    if (res.totalPages !== null) {
      if (res.releases.length === 0 && page < res.totalPages) {
        throw new Error(`AniLiberty catalog page ${page} was empty before the last page (${res.totalPages})`);
      }
      all.push(...res.releases);
      if (page >= res.totalPages) return all;
      continue;
    }
    if (res.releases.length === 0) {
      if (page === 1) throw new Error("AniLiberty catalog returned no releases");
      return all;
    }
    all.push(...res.releases);
  }
  throw new Error(`AniLiberty catalog exceeded ${MAX_PAGES} pages`);
}

let cache: { index: CatalogIndex; expiresAt: number } | null = null;
let inflight: Promise<CatalogIndex> | null = null;

export type LoadCatalogOptions = {
  /** Ignore the cached index and fetch again. */
  force?: boolean;
  now?: () => number;
  /** Injection point for tests; defaults to the live AniLiberty catalog. */
  fetchPage?: PageFetcher;
};

/**
 * Returns the catalog index, cached for 24h. Concurrent callers share one in-flight
 * load. Failed loads are not cached.
 */
export function loadCatalogIndex(options: LoadCatalogOptions = {}): Promise<CatalogIndex> {
  const now = options.now ?? Date.now;
  if (!options.force && cache && cache.expiresAt > now()) return Promise.resolve(cache.index);
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const releases = await collectCatalogReleases(options.fetchPage ?? getCatalogPage);
      const index = buildCatalogIndex(releases, now());
      cache = { index, expiresAt: now() + CACHE_TTL_MS };
      log.info("catalog index loaded", {
        releases: index.byRelease.size,
        withMalId: index.byMal.size,
        withShikimoriId: index.byShikimori.size,
      });
      return index;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
