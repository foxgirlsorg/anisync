import { test } from "node:test";
import assert from "node:assert/strict";
import { createProgressStore, FINISHED_RETENTION_MS, type LiveCounts, type RunEntry } from "@/lib/sync/progress";

/** A store driven by a hand-moved clock, so timestamps and expiry are exact. */
function makeStore(retentionMs?: number) {
  let t = 1_000_000;
  const store = createProgressStore({ now: () => t, retentionMs });
  return {
    store,
    advance(ms: number) {
      t += ms;
    },
  };
}

test("snapshot is null for a user with no run", () => {
  const { store } = makeStore();
  assert.equal(store.snapshotProgress("u1"), null);
});

test("a run goes pending, running, done through the lifecycle", () => {
  const { store, advance } = makeStore();
  store.startProgress("u1", "run-1", "MAL", ["ANILIST", "SHIKIMORI"]);

  let snap = store.snapshotProgress("u1");
  assert.ok(snap);
  assert.equal(snap.runId, "run-1");
  assert.equal(snap.status, "running");
  assert.equal(snap.finishedAt, null);
  assert.deepEqual(snap.source, { service: "MAL", state: "pending", entries: null, startedAt: null, finishedAt: null });
  assert.deepEqual(
    snap.destinations.map((d) => d.state),
    ["pending", "pending"]
  );

  advance(1000);
  store.setSourceState("u1", "reading");
  assert.equal(store.snapshotProgress("u1")?.source.state, "reading");

  advance(2000);
  store.setSourceState("u1", "done", 42);
  snap = store.snapshotProgress("u1");
  assert.equal(snap?.source.state, "done");
  assert.equal(snap?.source.entries, 42);
  assert.equal(snap?.source.startedAt, 1_001_000);
  assert.equal(snap?.source.finishedAt, 1_003_000);

  advance(500);
  store.beginDestination("u1", "ANILIST", 10);
  snap = store.snapshotProgress("u1");
  assert.equal(snap?.destinations[0].state, "running");
  assert.equal(snap?.destinations[0].total, 10);
  assert.equal(snap?.destinations[0].startedAt, 1_003_500);
  assert.equal(snap?.destinations[1].state, "pending");

  store.finishDestination("u1", "ANILIST", "done");
  store.beginDestination("u1", "SHIKIMORI", 3);
  store.finishDestination("u1", "SHIKIMORI", "failed");
  store.finishProgress("u1", "partial");

  snap = store.snapshotProgress("u1");
  assert.equal(snap?.status, "finished");
  assert.equal(snap?.finishedAt, 1_003_500);
  assert.equal(snap?.destinations[0].state, "done");
  assert.equal(snap?.destinations[1].state, "failed");
});

test("finishProgress with failed sets status failed and fails destinations still running", () => {
  const { store } = makeStore();
  store.startProgress("u1", "run-2", "ANILIBERTY", ["MAL"]);
  store.beginDestination("u1", "MAL", 5);
  store.finishProgress("u1", "failed");

  const snap = store.snapshotProgress("u1");
  assert.equal(snap?.status, "failed");
  assert.equal(snap?.destinations[0].state, "failed");
  assert.notEqual(snap?.destinations[0].finishedAt, null);
});

test("finishProgress leaves destinations that never started as pending", () => {
  const { store } = makeStore();
  store.startProgress("u1", "run-3", "MAL", ["ANILIST"]);
  store.finishProgress("u1", "failed");
  assert.equal(store.snapshotProgress("u1")?.destinations[0].state, "pending");
});

test("processed is the sum of created, updated, unchanged and skipped", () => {
  const { store } = makeStore();
  store.startProgress("u1", "run-4", "MAL", ["ANILIST"]);
  store.beginDestination("u1", "ANILIST", 20);
  store.attachLiveCounts("u1", "ANILIST", { created: 2, updated: 3, unchanged: 4, skipped: 1 });

  const dest = store.snapshotProgress("u1")?.destinations[0];
  assert.equal(dest?.processed, 10);
  assert.equal(dest?.created, 2);
  assert.equal(dest?.updated, 3);
  assert.equal(dest?.unchanged, 4);
  assert.equal(dest?.skipped, 1);
  assert.equal(dest?.total, 20);
});

test("attached live counts are read by reference, so later mutations show in snapshots", () => {
  const { store } = makeStore();
  const live: LiveCounts = { created: 0, updated: 0, unchanged: 0, skipped: 0 };
  store.startProgress("u1", "run-5", "MAL", ["ANILIST"]);
  store.beginDestination("u1", "ANILIST", 4);
  store.attachLiveCounts("u1", "ANILIST", live);

  assert.equal(store.snapshotProgress("u1")?.destinations[0].processed, 0);

  // The apply function mutates the object it created; the next snapshot must see it.
  live.created++;
  live.unchanged += 2;
  const dest = store.snapshotProgress("u1")?.destinations[0];
  assert.equal(dest?.created, 1);
  assert.equal(dest?.unchanged, 2);
  assert.equal(dest?.processed, 3);
});

test("a snapshot copies the source so callers cannot change the store", () => {
  const { store } = makeStore();
  store.startProgress("u1", "run-6", "MAL", []);
  const snap = store.snapshotProgress("u1");
  if (snap) snap.source.state = "done";
  assert.equal(store.snapshotProgress("u1")?.source.state, "pending");
});

test("starting a new run replaces the previous one for the same user", () => {
  const { store } = makeStore();
  store.startProgress("u1", "old", "MAL", ["ANILIST"]);
  store.finishProgress("u1", "success");
  store.startProgress("u1", "new", "ANILIBERTY", []);
  const snap = store.snapshotProgress("u1");
  assert.equal(snap?.runId, "new");
  assert.equal(snap?.status, "running");
});

test("updates for a user with no run are ignored and never throw", () => {
  const { store } = makeStore();
  store.setSourceState("ghost", "done", 1);
  store.beginDestination("ghost", "MAL", 1);
  store.attachLiveCounts("ghost", "MAL", { created: 1, updated: 0, unchanged: 0, skipped: 0 });
  store.finishDestination("ghost", "MAL", "done");
  store.finishProgress("ghost", "success");
  assert.equal(store.snapshotProgress("ghost"), null);
});

test("a finished run stays readable within the retention window and is dropped after it", () => {
  const { store, advance } = makeStore();
  store.startProgress("u1", "run-7", "MAL", []);
  store.finishProgress("u1", "success");

  advance(FINISHED_RETENTION_MS);
  assert.notEqual(store.snapshotProgress("u1"), null, "still kept exactly at the retention limit");

  advance(1);
  assert.equal(store.snapshotProgress("u1"), null, "dropped once past the retention limit");
});

test("a running run is never expired, however old it is", () => {
  const { store, advance } = makeStore();
  store.startProgress("u1", "run-8", "MAL", []);
  advance(10 * FINISHED_RETENTION_MS);
  assert.equal(store.snapshotProgress("u1")?.status, "running");
});

test("a custom retention window is honoured", () => {
  const { store, advance } = makeStore(1000);
  store.startProgress("u1", "run-9", "MAL", []);
  store.finishProgress("u1", "failed");
  advance(1001);
  assert.equal(store.snapshotProgress("u1"), null);
});

test("expired entries are pruned on access for other users too", () => {
  const entries = new Map<string, RunEntry>();
  let t = 0;
  const store = createProgressStore({ now: () => t, retentionMs: 100, entries });
  store.startProgress("a", "r1", "MAL", []);
  store.finishProgress("a", "success");
  t = 500;
  store.startProgress("b", "r2", "MAL", []);
  assert.equal(entries.has("a"), false);
  assert.equal(entries.has("b"), true);
});

test("two stores sharing one map see the same runs (survives a module reload)", () => {
  const entries = new Map<string, RunEntry>();
  const first = createProgressStore({ entries });
  const second = createProgressStore({ entries });
  first.startProgress("u1", "run-10", "MAL", ["MAL"]);
  assert.equal(second.snapshotProgress("u1")?.runId, "run-10");
});

test("a destination skipped because nothing changed reports noChanges, and a normal one does not", () => {
  const { store } = makeStore();
  store.startProgress("u1", "run-3", "MAL", ["ANILIST", "SHIKIMORI"]);
  store.beginDestination("u1", "ANILIST", 4);
  store.attachLiveCounts("u1", "ANILIST", { created: 0, updated: 0, unchanged: 4, skipped: 0 });
  store.finishDestination("u1", "ANILIST", "done", true);
  store.beginDestination("u1", "SHIKIMORI", 4);
  store.finishDestination("u1", "SHIKIMORI", "done");

  const snap = store.snapshotProgress("u1");
  assert.equal(snap?.destinations[0].noChanges, true);
  assert.equal(snap?.destinations[0].state, "done");
  assert.equal(snap?.destinations[0].processed, 4);
  assert.equal(snap?.destinations[1].noChanges, false);
});
