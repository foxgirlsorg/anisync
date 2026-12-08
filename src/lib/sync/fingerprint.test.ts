import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSyncFingerprint, SYNC_LOGIC_VERSION, type FingerprintDestination } from "@/lib/sync/fingerprint";
import type { NormalizedEntry } from "@/lib/providers/types";

function entry(overrides: Partial<NormalizedEntry> = {}): NormalizedEntry {
  return {
    malId: 1,
    mediaKind: "ANIME",
    title: "Title",
    status: "CURRENT",
    score: 8,
    progress: 3,
    progressVolumes: null,
    repeatCount: 0,
    priority: 1,
    startDate: "2024-01-02",
    finishDate: null,
    notes: "a note",
    customLists: ["favourites"],
    ...overrides,
  };
}

const DEST: FingerprintDestination = {
  importAnime: true,
  importManga: true,
  importStatus: true,
  importProgress: true,
  importRatings: true,
  ratingRoundMode: "NEAREST",
  importNotes: false,
  importCustomLists: false,
  importStartDate: true,
  importFinishDate: true,
  importRewatches: true,
  importPriority: false,
  destructive: false,
};

function fp(overrides: { entries?: NormalizedEntry[]; dest?: Partial<FingerprintDestination>; sourceService?: string } = {}) {
  return computeSyncFingerprint({
    sourceService: overrides.sourceService ?? "MAL",
    entries: overrides.entries ?? [entry(), entry({ malId: 2, title: "Second", score: 5 })],
    dest: { ...DEST, ...overrides.dest },
    logicVersion: SYNC_LOGIC_VERSION,
  });
}

test("same input gives the same sha256 hex", () => {
  const a = fp();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(fp(), a);
});

test("entry order does not change the fingerprint", () => {
  const first = entry();
  const second = entry({ malId: 2, title: "Second", score: 5 });
  assert.equal(fp({ entries: [first, second] }), fp({ entries: [second, first] }));
});

test("anime and manga with the same malId are distinct and order-independent", () => {
  const anime = entry({ malId: 7, mediaKind: "ANIME" });
  const manga = entry({ malId: 7, mediaKind: "MANGA", progressVolumes: 2 });
  assert.equal(fp({ entries: [anime, manga] }), fp({ entries: [manga, anime] }));
  assert.notEqual(fp({ entries: [anime, manga] }), fp({ entries: [anime] }));
});

test("changing a written field changes the fingerprint", () => {
  const base = fp();
  assert.notEqual(fp({ entries: [entry({ status: "COMPLETED" }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  assert.notEqual(fp({ entries: [entry({ score: 9 }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  assert.notEqual(fp({ entries: [entry({ progress: 4 }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  assert.notEqual(fp({ entries: [entry({ startDate: "2024-02-02" }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
});

test("changing a field this destination does not write leaves the fingerprint alone", () => {
  const base = fp();
  // importNotes is false, so notes are not written.
  assert.equal(fp({ entries: [entry({ notes: "changed" }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  // importCustomLists and importPriority are false.
  assert.equal(fp({ entries: [entry({ customLists: ["other"] }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  assert.equal(fp({ entries: [entry({ priority: 2 }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
  // The title is never written.
  assert.equal(fp({ entries: [entry({ title: "Renamed" }), entry({ malId: 2, title: "Second", score: 5 })] }), base);
});

test("an unknown score is not part of the fingerprint", () => {
  const unknown = entry({ scoreKnown: false, score: 0 });
  const withoutScore = fp({ entries: [unknown, entry({ malId: 2, title: "Second", score: 5 })] });
  assert.equal(fp({ entries: [entry({ scoreKnown: false, score: 3 }), entry({ malId: 2, title: "Second", score: 5 })] }), withoutScore);
  assert.notEqual(fp(), withoutScore);
});

test("changing any destination flag changes the fingerprint", () => {
  const base = fp();
  const flags: (keyof FingerprintDestination)[] = [
    "importAnime",
    "importManga",
    "importStatus",
    "importProgress",
    "importRatings",
    "importNotes",
    "importCustomLists",
    "importStartDate",
    "importFinishDate",
    "importRewatches",
    "importPriority",
    "destructive",
  ];
  for (const flag of flags) {
    const current = DEST[flag];
    assert.notEqual(fp({ dest: { [flag]: !current } as Partial<FingerprintDestination> }), base, `flag ${flag}`);
  }
  assert.notEqual(fp({ dest: { ratingRoundMode: "FLOOR" } }), base);
});

test("a different source service changes the fingerprint", () => {
  assert.notEqual(fp({ sourceService: "ANILIST" }), fp({ sourceService: "MAL" }));
});

test("skipped source releases and an incomplete source read change the fingerprint", () => {
  const entries = [entry()];
  const base = { sourceService: "ANILIBERTY", entries, dest: DEST, logicVersion: SYNC_LOGIC_VERSION };
  const plain = computeSyncFingerprint(base);
  assert.notEqual(computeSyncFingerprint({ ...base, sourceSkipped: 2 }), plain);
  assert.notEqual(computeSyncFingerprint({ ...base, sourceIncomplete: true }), plain);
});

test("a different logic version changes the fingerprint", () => {
  const entries = [entry()];
  const a = computeSyncFingerprint({ sourceService: "MAL", entries, dest: DEST, logicVersion: 1 });
  const b = computeSyncFingerprint({ sourceService: "MAL", entries, dest: DEST, logicVersion: 2 });
  assert.notEqual(a, b);
});
