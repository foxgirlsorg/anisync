import { createHash } from "node:crypto";
import type { NormalizedEntry } from "@/lib/providers/types";
import { writeFieldsFor } from "@/lib/sync/rules";

/**
 * Fingerprint of everything that decides what a destination sync would write: the source list (only
 * the fields this destination actually writes), the destination's effective settings, and the source-side
 * skip state. A destination whose fingerprint equals the one stored after its last successful sync has
 * nothing new to do, so the engine skips it without touching the destination service.
 *
 * Bump SYNC_LOGIC_VERSION whenever the way entries are written changes, so every destination syncs once more.
 */
export const SYNC_LOGIC_VERSION = 1;

/** The destination flags that decide what is written. Structurally compatible with the engine's effective destination. */
export type FingerprintDestination = {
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
  destructive: boolean;
};

export type SyncFingerprintInput = {
  sourceService: string;
  /** The entries this destination will be synced with (already filtered by kind). */
  entries: NormalizedEntry[];
  dest: FingerprintDestination;
  logicVersion: number;
  /** Source-side releases that were skipped before reaching the destination. */
  sourceSkipped?: number;
  /** True when the source read was partial. */
  sourceIncomplete?: boolean;
};

/** Canonical view of one entry: only the fields this destination writes, in a fixed key order. */
function canonicalEntry(entry: NormalizedEntry, dest: FingerprintDestination): Record<string, unknown> {
  const fields = writeFieldsFor(entry, {
    status: dest.importStatus,
    progress: dest.importProgress,
    score: dest.importRatings,
  });
  const out: Record<string, unknown> = {
    malId: entry.malId,
    mediaKind: entry.mediaKind,
  };
  if (fields.status) out.status = entry.status;
  if (fields.score) {
    out.score = entry.score;
    out.ratingRoundMode = dest.ratingRoundMode;
  }
  if (fields.progress) {
    out.progress = entry.progress;
    if (entry.mediaKind === "MANGA") out.progressVolumes = entry.progressVolumes;
  }
  if (dest.importRewatches) out.repeatCount = entry.repeatCount;
  if (dest.importPriority) out.priority = entry.priority;
  if (dest.importStartDate) out.startDate = entry.startDate;
  if (dest.importFinishDate) out.finishDate = entry.finishDate;
  if (dest.importNotes) out.notes = entry.notes;
  if (dest.importCustomLists) out.customLists = [...entry.customLists].sort();
  return out;
}

function compareEntries(a: NormalizedEntry, b: NormalizedEntry): number {
  if (a.mediaKind !== b.mediaKind) return a.mediaKind < b.mediaKind ? -1 : 1;
  return a.malId - b.malId;
}

/**
 * Deterministic sha256 (hex) over the canonical input. Entry order does not matter; a field that is not
 * written for this destination does not affect the result.
 */
export function computeSyncFingerprint(input: SyncFingerprintInput): string {
  const { dest } = input;
  const sorted = [...input.entries].sort(compareEntries);
  const canonical = {
    v: input.logicVersion,
    source: input.sourceService,
    flags: {
      importAnime: dest.importAnime,
      importManga: dest.importManga,
      importStatus: dest.importStatus,
      importProgress: dest.importProgress,
      importRatings: dest.importRatings,
      ratingRoundMode: dest.ratingRoundMode,
      importNotes: dest.importNotes,
      importCustomLists: dest.importCustomLists,
      importStartDate: dest.importStartDate,
      importFinishDate: dest.importFinishDate,
      importRewatches: dest.importRewatches,
      importPriority: dest.importPriority,
      destructive: dest.destructive,
    },
    sourceSkipped: input.sourceSkipped ?? 0,
    sourceIncomplete: input.sourceIncomplete ?? false,
    entries: sorted.map((e) => canonicalEntry(e, dest)),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
