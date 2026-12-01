import { test } from "node:test";
import assert from "node:assert/strict";
import { RUN_RETENTION_MS, retentionCutoff } from "@/worker/maintenance";
import { ACTIVE_RUN_WINDOW_MS, activeRunWindowStart, capSkippedEntries, MAX_STORED_SKIPPED_ENTRIES } from "@/lib/sync/engine";

const NOW = new Date("2026-11-30T12:00:00.000Z");

test("retention cutoff is 90 days before now", () => {
  assert.equal(RUN_RETENTION_MS, 90 * 24 * 60 * 60 * 1000);
  assert.equal(retentionCutoff(NOW).toISOString(), "2026-09-01T12:00:00.000Z");
});

test("active run window is 30 minutes before now", () => {
  assert.equal(ACTIVE_RUN_WINDOW_MS, 30 * 60 * 1000);
  assert.equal(activeRunWindowStart(NOW).toISOString(), "2026-11-30T11:30:00.000Z");
});

test("capSkippedEntries keeps the first entries in order and leaves short lists alone", () => {
  const entries = Array.from({ length: MAX_STORED_SKIPPED_ENTRIES + 25 }, (_, i) => i);
  const capped = capSkippedEntries(entries);
  assert.equal(capped.length, MAX_STORED_SKIPPED_ENTRIES);
  assert.equal(capped[0], 0);
  assert.equal(capped[capped.length - 1], MAX_STORED_SKIPPED_ENTRIES - 1);
  assert.deepEqual(capSkippedEntries([1, 2, 3], 3), [1, 2, 3]);
  assert.deepEqual(capSkippedEntries([1, 2, 3], 2), [1, 2]);
  assert.deepEqual(capSkippedEntries([]), []);
});
