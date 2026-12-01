import { test } from "node:test";
import assert from "node:assert/strict";
import { AnilibertyAuthError } from "@/lib/providers/aniliberty";
import { buildCatalogIndex } from "@/lib/providers/anilibertyIndex";
import type { CatalogRelease } from "@/lib/providers/aniliberty";
import type { NormalizedEntry, SkippedEntry } from "@/lib/providers/types";
import {
  ANILIBERTY_RECONNECT_MESSAGE,
  buildAnilibertySourceEntries,
  chunkItems,
  destinationErrorReason,
  effectiveDestination,
  planAnilibertyWrite,
  ratingReadPlan,
  releasesToRemove,
  SOURCE_RATING_FETCH_LIMIT,
  destructiveBlockReason,
  episodesToMark,
  ratingReadAllowed,
  targetForMal,
  unknownRowSkips,
  withSourceSkipped,
  writeFieldsFor,
  type DestinationFlags,
} from "@/lib/sync/rules";

// --- fixtures (no network) ----------------------------------------------------

const releases: CatalogRelease[] = [
  { releaseId: 1, malId: 100, shikimoriId: 100, name: "Alpha" },
  { releaseId: 2, malId: null, shikimoriId: 200, name: "Beta (shikimori only)" },
  { releaseId: 3, malId: null, shikimoriId: null, name: "Gamma (no ids)" },
  { releaseId: 4, malId: 400, shikimoriId: null, name: "Delta" },
  // Two AniLiberty releases both linked to MAL 500 -> ambiguous.
  { releaseId: 5, malId: 500, shikimoriId: null, name: "Epsilon A" },
  { releaseId: 6, malId: 500, shikimoriId: null, name: "Epsilon B" },
  // Release 7 has no MAL id, but its Shikimori id 100 collides with release 1's MAL id.
  { releaseId: 7, malId: null, shikimoriId: 100, name: "Zeta" },
];
const index = buildCatalogIndex(releases, 0);

const baseDest: DestinationFlags = {
  service: "MAL",
  enabled: true,
  destructive: true,
  importAnime: true,
  importManga: true,
  importStatus: true,
  importProgress: true,
  importRatings: true,
  ratingRoundMode: "NEAREST",
  importNotes: true,
  importCustomLists: true,
  importStartDate: true,
  importFinishDate: true,
  importRewatches: true,
  importPriority: true,
};

const UNSUPPORTED = [
  "importManga",
  "importNotes",
  "importCustomLists",
  "importStartDate",
  "importFinishDate",
  "importRewatches",
  "importPriority",
] as const;

// --- effectiveDestination -----------------------------------------------------

test("AniLiberty source forces dates, notes, rewatches, priority, custom lists and manga off", () => {
  const out = effectiveDestination(baseDest, "ANILIBERTY");
  for (const key of UNSUPPORTED) assert.equal(out[key], false, key);
  // What AniLiberty can carry is untouched, progress included.
  assert.equal(out.importStatus, true);
  assert.equal(out.importProgress, true);
  assert.equal(out.importRatings, true);
  assert.equal(out.importAnime, true);
  // Destructive is never run when AniLiberty is the source.
  assert.equal(out.destructive, false);
});

test("AniLiberty as destination keeps progress on, and forces the other unsupported fields off", () => {
  const out = effectiveDestination({ ...baseDest, service: "ANILIBERTY" }, "MAL");
  assert.equal(out.importProgress, true);
  assert.equal(out.importStatus, true);
  assert.equal(out.importRatings, true);
});

test("AniLiberty as a source keeps progress on for a destination that imports it", () => {
  assert.equal(effectiveDestination({ ...baseDest, importProgress: false }, "ANILIBERTY").importProgress, false);
  assert.equal(effectiveDestination(baseDest, "ANILIBERTY").importProgress, true);
});

test("AniLiberty as destination keeps destructive as configured (it only removes its own releases)", () => {
  assert.equal(effectiveDestination(baseDest, "MAL").destructive, true);
  assert.equal(effectiveDestination({ ...baseDest, service: "ANILIBERTY" }, "MAL").destructive, true);
});

test("AniLiberty destination forces the same fields off, whatever the source", () => {
  const out = effectiveDestination({ ...baseDest, service: "ANILIBERTY" }, "MAL");
  for (const key of UNSUPPORTED) assert.equal(out[key], false, key);
  assert.equal(out.importStatus, true);
});

test("other source and destination pairs are returned unchanged", () => {
  const out = effectiveDestination(baseDest, "SHIKIMORI");
  assert.equal(out, baseDest);
  for (const key of UNSUPPORTED) assert.equal(baseDest[key], true, key);
});

test("effectiveDestination does not mutate the configured object", () => {
  const copy = { ...baseDest };
  effectiveDestination(baseDest, "ANILIBERTY");
  assert.deepEqual(baseDest, copy);
});

// --- writeFieldsFor -----------------------------------------------------------

test("an entry with an unknown score never writes or diffs the score", () => {
  const entry = { scoreKnown: false } as NormalizedEntry;
  assert.equal(writeFieldsFor(entry, { score: true, status: true }).score, false);
  assert.equal(writeFieldsFor(entry, { score: true, status: true }).status, true);
});

test("known and unspecified scores keep the destination's score flag", () => {
  const known = { scoreKnown: true } as NormalizedEntry;
  const unspecified = {} as NormalizedEntry;
  assert.equal(writeFieldsFor(known, { score: true }).score, true);
  assert.equal(writeFieldsFor(unspecified, { score: true }).score, true);
});

test("an entry with unknown progress never writes or diffs progress, and leaves the other flags alone", () => {
  const entry = { progressKnown: false } as NormalizedEntry;
  const out = writeFieldsFor(entry, { progress: true, score: true, status: true });
  assert.equal(out.progress, false);
  assert.equal(out.score, true);
  assert.equal(out.status, true);
});

test("known and unspecified progress keep the destination's progress flag", () => {
  assert.equal(writeFieldsFor({ progressKnown: true } as NormalizedEntry, { progress: true }).progress, true);
  assert.equal(writeFieldsFor({} as NormalizedEntry, { progress: true }).progress, true);
});

test("unknown scores and unknown progress are both respected together", () => {
  const entry = { scoreKnown: false, progressKnown: false } as NormalizedEntry;
  const out = writeFieldsFor(entry, { progress: true, score: true });
  assert.equal(out.progress, false);
  assert.equal(out.score, false);
});

// --- buildAnilibertySourceEntries ---------------------------------------------

const collections = [
  { releaseId: 1, type: "WATCHING" as const },
  { releaseId: 2, type: "WATCHED" as const },
  { releaseId: 3, type: "PLANNED" as const },
  { releaseId: 4, type: "ABANDONED" as const },
  { releaseId: 999, type: "PLANNED" as const }, // not in the index at all
];

test("source entries map statuses and keep progress/dates/notes neutral", () => {
  const built = buildAnilibertySourceEntries([collections[0], collections[3]], index);
  assert.deepEqual(built.entries.map((e) => [e.malId, e.status]), [
    [100, "CURRENT"],
    [400, "DROPPED"],
  ]);
  const e = built.entries[0];
  assert.equal(e.mediaKind, "ANIME");
  assert.equal(e.title, "Alpha");
  assert.equal(e.progress, 0);
  assert.equal(e.startDate, null);
  assert.equal(e.finishDate, null);
  assert.equal(e.notes, null);
  assert.equal(e.repeatCount, 0);
  assert.equal(e.priority, 0);
  assert.deepEqual(e.customLists, []);
  assert.equal(e.progressVolumes, null);
});

test("releases without a usable id are skipped with a reason, not dropped", () => {
  const built = buildAnilibertySourceEntries(collections, index);
  const byRef = new Map(built.skipped.map((s) => [s.externalRef, s]));
  assert.equal(byRef.get("aniliberty:3")?.reason, "AniLiberty release has no MAL/Shikimori id");
  assert.equal(byRef.get("aniliberty:3")?.title, "Gamma (no ids)");
  assert.equal(byRef.get("aniliberty:999")?.reason, "AniLiberty release is not in the AniLiberty catalog");
  assert.equal(byRef.get("aniliberty:999")?.title, "AniLiberty release #999");
  assert.equal(byRef.get("aniliberty:999")?.malId, undefined);
});

test("a shikimori-only release resolves to its shikimori id as the MAL id", () => {
  const built = buildAnilibertySourceEntries([collections[1]], index);
  assert.equal(built.entries.length, 1);
  assert.equal(built.entries[0].malId, 200);
  assert.equal(built.entries[0].status, "COMPLETED");
  assert.equal(built.releaseIdByMal.get(200), 2);
});

test("two releases resolving to one MAL id are both skipped as ambiguous", () => {
  const built = buildAnilibertySourceEntries(
    [
      { releaseId: 5, type: "WATCHING" },
      { releaseId: 6, type: "WATCHED" },
    ],
    index
  );
  assert.equal(built.entries.length, 0);
  assert.equal(built.skipped.length, 2);
  for (const s of built.skipped) {
    assert.equal(s.malId, 500);
    assert.equal(s.reason, "Ambiguous: 2 AniLiberty releases map to this MAL id");
  }
});

test("without ratings every entry has an unknown score", () => {
  const built = buildAnilibertySourceEntries([collections[0]], index);
  assert.equal(built.entries[0].scoreKnown, false);
});

test("with a rating map, numeric ratings are known and an unrated title is unknown, never 0", () => {
  const scores = new Map<number, number | null>([
    [1, 8],
    [4, null],
  ]);
  const built = buildAnilibertySourceEntries([collections[0], collections[3]], index, scores);
  const alpha = built.entries.find((e) => e.malId === 100)!;
  const delta = built.entries.find((e) => e.malId === 400)!;
  assert.equal(alpha.scoreKnown, true);
  assert.equal(alpha.score, 8);
  assert.equal(delta.scoreKnown, false);
  assert.equal(delta.score, 0);
  // An unknown score must not reach the destination as a write.
  assert.equal(writeFieldsFor(delta, { score: true }).score, false);
});

test("an unrated AniLiberty title never produces a score write, so an existing rating is not overwritten with 0", () => {
  const built = buildAnilibertySourceEntries([collections[3]], index, new Map<number, number | null>([[4, null]]));
  const entry = built.entries[0];
  assert.equal(entry.scoreKnown, false);
  assert.equal(writeFieldsFor(entry, { score: true, status: true }).score, false);
});

test("collection rows with unrecognised types become visible skips", () => {
  const skips = unknownRowSkips([{ releaseId: 1, rawType: "NEW_THING" }, { releaseId: 999, rawType: "X" }], index);
  assert.equal(skips.length, 2);
  assert.equal(skips[0].externalRef, "aniliberty:1");
  assert.equal(skips[0].title, "Alpha");
  assert.match(skips[0].reason, /"NEW_THING" is not recognised/);
});

// --- destructive guard and rating cap ------------------------------------------

test("destructive passes are blocked for an incomplete or empty source, and for AniLiberty", () => {
  assert.equal(destructiveBlockReason({ sourceService: "MAL", sourceCount: 5, sourceIncomplete: false }), null);
  assert.match(destructiveBlockReason({ sourceService: "MAL", sourceCount: 5, sourceIncomplete: true }) ?? "", /incomplete/);
  assert.match(destructiveBlockReason({ sourceService: "MAL", sourceCount: 0, sourceIncomplete: false }) ?? "", /no entries/);
  assert.match(destructiveBlockReason({ sourceService: "ANILIBERTY", sourceCount: 5, sourceIncomplete: false }) ?? "", /AniLiberty is the source/);
});

test("destination rating reads are capped at the shared limit", () => {
  assert.equal(ratingReadAllowed(0), true);
  assert.equal(ratingReadAllowed(SOURCE_RATING_FETCH_LIMIT - 1), true);
  assert.equal(ratingReadAllowed(SOURCE_RATING_FETCH_LIMIT), false);
});

test("a release whose rating read failed stays unknown even when other ratings are known", () => {
  const scores = new Map<number, number | null>([[1, 6]]);
  const built = buildAnilibertySourceEntries([collections[0], collections[3]], index, scores);
  assert.equal(built.entries.find((e) => e.malId === 100)!.scoreKnown, true);
  assert.equal(built.entries.find((e) => e.malId === 400)!.scoreKnown, false);
});

// --- progress (watched episodes) -----------------------------------------------

test("without a progress map every AniLiberty entry has unknown progress", () => {
  const built = buildAnilibertySourceEntries([collections[0]], index);
  assert.equal(built.entries[0].progress, 0);
  assert.equal(built.entries[0].progressKnown, false);
});

test("with a progress map, watched releases carry their progress and are known", () => {
  const progress = new Map<number, number>([[1, 7]]);
  const built = buildAnilibertySourceEntries([collections[0], collections[3]], index, undefined, progress);
  const alpha = built.entries.find((e) => e.malId === 100)!;
  const delta = built.entries.find((e) => e.malId === 400)!;
  assert.equal(alpha.progress, 7);
  assert.equal(alpha.progressKnown, true);
  // Delta is DROPPED with no history: progress 0 is a real, known value.
  assert.equal(delta.progress, 0);
  assert.equal(delta.progressKnown, true);
});

test("a COMPLETED entry with no history keeps progress 0 but is unknown, so it is never written", () => {
  const progress = new Map<number, number>();
  const built = buildAnilibertySourceEntries([collections[1]], index, undefined, progress);
  const entry = built.entries[0];
  assert.equal(entry.status, "COMPLETED");
  assert.equal(entry.progress, 0);
  assert.equal(entry.progressKnown, false);
  assert.equal(writeFieldsFor(entry, { progress: true, status: true }).progress, false);
});

test("episodesToMark returns unwatched episodes up to the target only", () => {
  const episodes = [
    { id: "a", ordinal: 1 },
    { id: "b", ordinal: 2 },
    { id: "c", ordinal: 3 },
    { id: "d", ordinal: 4 },
  ];
  assert.deepEqual(episodesToMark(episodes, new Set(["a"]), 3), ["b", "c"]);
});

test("episodesToMark never includes episodes above the target, and a short release gives what exists", () => {
  const episodes = [
    { id: "a", ordinal: 1 },
    { id: "b", ordinal: 12.5 },
  ];
  assert.deepEqual(episodesToMark(episodes, new Set(), 12), ["a"]);
  assert.deepEqual(episodesToMark(episodes, new Set(), 50), ["a", "b"]);
});

test("episodesToMark returns nothing when every episode up to the target is already watched", () => {
  const episodes = [
    { id: "a", ordinal: 1 },
    { id: "b", ordinal: 2 },
  ];
  assert.deepEqual(episodesToMark(episodes, new Set(["a", "b"]), 2), []);
});

// --- ratingReadPlan -----------------------------------------------------------

test("ratings are not read unless a destination imports them", () => {
  assert.deepEqual(ratingReadPlan(10, false), { read: false, tooMany: false });
});

test("ratings are read up to the limit and flagged beyond it", () => {
  assert.deepEqual(ratingReadPlan(SOURCE_RATING_FETCH_LIMIT, true), { read: true, tooMany: false });
  assert.deepEqual(ratingReadPlan(SOURCE_RATING_FETCH_LIMIT + 1, true), { read: false, tooMany: true });
});

// --- destination mapping -------------------------------------------------------

test("MAL id to AniLiberty release: ok, missing and ambiguous", () => {
  assert.deepEqual(targetForMal(index, 100), { kind: "ok", releaseId: 1 });
  assert.deepEqual(targetForMal(index, 12345), { kind: "skip", reason: "Not on AniLiberty" });
  assert.deepEqual(targetForMal(index, 500), { kind: "skip", reason: "Ambiguous: 2 AniLiberty releases" });
});

// --- planAnilibertyWrite ------------------------------------------------------

test("a new entry is created with its status and the score when known", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "CURRENT", existingType: undefined, writeStatus: true, scoreTarget: 7, currentScore: undefined }),
    { kind: "create", collectionType: "WATCHING", rating: { set: 7 } }
  );
});

test("a new entry with an unknown score is created without a rating", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "PLANNING", existingType: undefined, writeStatus: true, scoreTarget: undefined, currentScore: undefined }),
    { kind: "create", collectionType: "PLANNED", rating: undefined }
  );
});

test("an up-to-date existing entry produces no write", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "COMPLETED", existingType: "WATCHED", writeStatus: true, scoreTarget: 8, currentScore: 8 }),
    { kind: "unchanged" }
  );
});

test("a changed status is written, and an unchanged score is not", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "COMPLETED", existingType: "WATCHING", writeStatus: true, scoreTarget: 8, currentScore: 8 }),
    { kind: "update", collectionType: "WATCHED", rating: undefined }
  );
});

test("status is not written when status sync is off", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "COMPLETED", existingType: "WATCHING", writeStatus: false, scoreTarget: undefined, currentScore: undefined }),
    { kind: "unchanged" }
  );
});

test("a different rating is set, and an unrated source clears an existing rating", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "CURRENT", existingType: "WATCHING", writeStatus: true, scoreTarget: 9, currentScore: 6 }),
    { kind: "update", collectionType: undefined, rating: { set: 9 } }
  );
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "CURRENT", existingType: "WATCHING", writeStatus: true, scoreTarget: 0, currentScore: 6 }),
    { kind: "update", collectionType: undefined, rating: { clear: true } }
  );
});

test("an existing entry whose rating was not read is not rated, and an unrated one is not cleared", () => {
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "CURRENT", existingType: "WATCHING", writeStatus: true, scoreTarget: 9, currentScore: undefined }),
    { kind: "unchanged" }
  );
  assert.deepEqual(
    planAnilibertyWrite({ desiredStatus: "CURRENT", existingType: "WATCHING", writeStatus: true, scoreTarget: 0, currentScore: null }),
    { kind: "unchanged" }
  );
});

// --- releasesToRemove --------------------------------------------------------

test("destructive removal only touches releases the index maps to a MAL id not in the source", () => {
  const current = [
    { releaseId: 1, type: "WATCHED" as const }, // MAL 100, in source
    { releaseId: 4, type: "WATCHED" as const }, // MAL 400, not in source -> remove
    { releaseId: 3, type: "WATCHED" as const }, // no ids -> keep
    { releaseId: 999, type: "WATCHED" as const }, // unknown to index -> keep
    { releaseId: 2, type: "WATCHED" as const }, // Shikimori fallback 200, not in source -> remove
  ];
  assert.deepEqual(releasesToRemove(current, index, new Set([100])), [4, 2]);
});

// --- helpers --------------------------------------------------------------------

test("source-side skips are added to the count and the list", () => {
  const result = withSourceSkipped(
    { created: 1, updated: 0, unchanged: 0, skipped: 1, skippedEntries: [{ malId: 1, title: "x", reason: "boom" }] as SkippedEntry[] },
    [{ externalRef: "aniliberty:3", title: "Gamma", reason: "AniLiberty release has no MAL/Shikimori id" }]
  );
  assert.equal(result.skipped, 2);
  assert.equal(result.skippedEntries.length, 2);
  assert.equal(result.skippedEntries[0].externalRef, "aniliberty:3");
});

test("no source-side skips leaves the result untouched", () => {
  const result = { created: 0, updated: 0, unchanged: 0, skipped: 0, skippedEntries: [] };
  assert.equal(withSourceSkipped(result, []), result);
});

test("an AniLiberty auth failure is reported with the reconnect message", () => {
  assert.equal(destinationErrorReason(new AnilibertyAuthError(401)), ANILIBERTY_RECONNECT_MESSAGE);
  assert.equal(destinationErrorReason(new Error("network down")), "network down");
});

test("chunkItems splits into fixed-size groups", () => {
  assert.deepEqual(chunkItems([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkItems([], 2), []);
});
