import { test } from "node:test";
import assert from "node:assert/strict";
import type { CatalogRelease } from "@/lib/providers/aniliberty";
import { buildCatalogIndex, collectCatalogReleases, loadCatalogIndex, resolveByMal, resolveToMal } from "@/lib/providers/anilibertyIndex";

const rel = (releaseId: number, malId: number | null, shikimoriId: number | null, name = `r${releaseId}`): CatalogRelease => ({
  releaseId,
  malId,
  shikimoriId,
  name,
});

const fixture = [
  rel(1, 100, 100), // plain match
  rel(2, 200, null), // mal only
  rel(3, null, 300), // shikimori only
  rel(4, null, null), // no ids
  rel(5, 400, 400), // duplicate target A
  rel(6, 400, 400), // duplicate target B -> MAL 400 is ambiguous
  rel(7, 500, 999), // mal 500, shikimori 999
  rel(8, null, 500), // shikimori 500 points at a different release than mal 500
];

const index = buildCatalogIndex(fixture, 0);

test("resolveByMal: a single mal.id match is ok via mal", () => {
  assert.deepEqual(resolveByMal(index, 100), { kind: "ok", releaseId: 1, via: "mal" });
});

test("resolveByMal: several releases for one MAL id are ambiguous, never guessed", () => {
  assert.deepEqual(resolveByMal(index, 400), { kind: "ambiguous", count: 2 });
});

test("resolveByMal: falls back to shikimori.id when no mal.id matches", () => {
  assert.deepEqual(resolveByMal(index, 300), { kind: "ok", releaseId: 3, via: "shikimori" });
});

test("resolveByMal: mal.id wins over a shikimori.id match", () => {
  assert.deepEqual(resolveByMal(index, 500), { kind: "ok", releaseId: 7, via: "mal" });
});

test("resolveByMal: unknown MAL id is missing", () => {
  assert.deepEqual(resolveByMal(index, 123456), { kind: "missing" });
});

test("resolveToMal: mal.id is used first", () => {
  assert.deepEqual(resolveToMal(index, 1), { kind: "ok", malId: 100, via: "mal" });
});

test("resolveToMal: shikimori.id is the fallback", () => {
  assert.deepEqual(resolveToMal(index, 3), { kind: "ok", malId: 300, via: "shikimori" });
});

test("resolveToMal: release with no ids is noId, unseen release is unknown", () => {
  assert.deepEqual(resolveToMal(index, 4), { kind: "noId" });
  assert.deepEqual(resolveToMal(index, 9999), { kind: "unknown" });
});

test("duplicate release rows are ignored and per-MAL lists stay unique", () => {
  const dup = buildCatalogIndex([rel(1, 100, null), rel(1, 100, null)], 0);
  assert.deepEqual(dup.byMal.get(100), [1]);
  assert.equal(dup.byRelease.size, 1);
});

test("loadCatalogIndex paginates until the last page and caches for 24h", async () => {
  const pages: number[] = [];
  const fetchPage = async (page: number) => {
    pages.push(page);
    const releases = page === 1 ? [rel(1, 100, null)] : [rel(2, 200, null)];
    return { releases, totalPages: 2 };
  };
  let clock = 1_000;
  const now = () => clock;
  const first = await loadCatalogIndex({ fetchPage, now, force: true });
  assert.deepEqual(pages, [1, 2]);
  assert.equal(resolveByMal(first, 200).kind, "ok");

  // Within 24h: served from cache, no new page requests.
  clock += 23 * 60 * 60 * 1000;
  const cached = await loadCatalogIndex({ fetchPage, now });
  assert.equal(cached, first);
  assert.deepEqual(pages, [1, 2]);

  // After 24h: reloads.
  clock += 2 * 60 * 60 * 1000;
  await loadCatalogIndex({ fetchPage, now, force: true });
  assert.deepEqual(pages, [1, 2, 1, 2]);
});

test("concurrent loads share one in-flight fetch", async () => {
  let calls = 0;
  const fetchPage = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    return { releases: [rel(1, 100, null)], totalPages: 1 };
  };
  const [a, b] = await Promise.all([
    loadCatalogIndex({ fetchPage, now: () => 42, force: true }),
    loadCatalogIndex({ fetchPage, now: () => 42, force: true }),
  ]);
  assert.equal(calls, 1);
  assert.equal(a, b);
});

// --- catalog completeness (fake pages, no network) ---------------------------

/** Serves `total` releases in pages of 50. `withTotal` controls whether meta.pagination.total_pages is sent. */
function fakeCatalog(total: number, withTotal: boolean) {
  const pageCount = Math.ceil(total / 50);
  const fetched: number[] = [];
  const fetchPage = async (page: number) => {
    fetched.push(page);
    const start = (page - 1) * 50;
    const releases = [];
    for (let i = start; i < Math.min(total, start + 50); i++) releases.push(rel(i + 1, i + 1000, null));
    return { releases, totalPages: withTotal ? pageCount : null };
  };
  return { fetchPage, fetched };
}

test("collectCatalogReleases reads every page when total_pages is given", async () => {
  const { fetchPage, fetched } = fakeCatalog(120, true);
  const all = await collectCatalogReleases(fetchPage);
  assert.equal(all.length, 120);
  assert.deepEqual(fetched, [1, 2, 3]);
});

test("without total_pages, a catalog whose size is an exact multiple of 50 still completes", async () => {
  const { fetchPage, fetched } = fakeCatalog(100, false);
  const all = await collectCatalogReleases(fetchPage);
  assert.equal(all.length, 100);
  assert.deepEqual(fetched, [1, 2, 3]); // page 3 is the empty page that ends the walk
});

test("without total_pages, a short page in the middle does not end the catalog", async () => {
  const pages: Record<number, number> = { 1: 50, 2: 7, 3: 50, 4: 0 };
  const fetched: number[] = [];
  let next = 1;
  const fetchPage = async (page: number) => {
    fetched.push(page);
    const size = pages[page];
    const releases = Array.from({ length: size }, () => rel(next++, next + 5000, null));
    return { releases, totalPages: null };
  };
  const all = await collectCatalogReleases(fetchPage);
  assert.equal(all.length, 107);
  assert.deepEqual(fetched, [1, 2, 3, 4]);
});

test("without total_pages, an empty first page is an error, not an empty catalog", async () => {
  const fetchPage = async () => ({ releases: [], totalPages: null });
  await assert.rejects(collectCatalogReleases(fetchPage), /returned no releases/);
});

test("an empty page before the declared last page is an error (never a partial catalog)", async () => {
  const fetchPage = async (page: number) => ({
    releases: page === 1 ? [rel(1, 100, null)] : [],
    totalPages: 3,
  });
  await assert.rejects(collectCatalogReleases(fetchPage), /empty before the last page/);
});

test("a catalog that never ends is an error, and a failed load is not cached", async () => {
  const fetchPage = async (page: number) => ({ releases: [rel(page, page + 1000, null)], totalPages: null });
  await assert.rejects(collectCatalogReleases(fetchPage), /exceeded/);

  // loadCatalogIndex must not cache a failed (unverified) load: the next call fetches again.
  let calls = 0;
  const flaky = async (page: number) => {
    calls++;
    if (page === 2) throw new Error("boom");
    return { releases: page === 1 ? [rel(1, 100, null)] : [], totalPages: 3 };
  };
  // A far-future clock makes any index cached by earlier tests (module-level cache) expired.
  const later = () => 10_000_000_000_000;
  await assert.rejects(loadCatalogIndex({ fetchPage: flaky, now: later, force: true }), /boom/);
  const callsAfterFailure = calls;
  await assert.rejects(loadCatalogIndex({ fetchPage: flaky, now: later }), /boom/);
  assert.ok(calls > callsAfterFailure, "failed load was served from cache");
});
