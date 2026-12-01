import type { NormalizedEntry } from "@/lib/providers/types";
import type { ServiceId } from "@/lib/constants";
import { entriesForKind, type ExportKind } from "@/lib/export/types";

/**
 * JSON export of a user's list in AniSync's own normalized shape. Pure: no I/O.
 * `jsonExportChunks` yields the document piece by piece for streaming; `buildJsonExport` joins them.
 */

export type JsonExportInput = {
  entries: NormalizedEntry[];
  kind: ExportKind;
  service: ServiceId;
  username: string | null;
  exportedAt: Date;
};

export const JSON_EXPORT_FORMAT = "anisync-list-export";
export const JSON_EXPORT_VERSION = 1;

/** Score is null when it was not read from the source (AniLiberty without ratings), so it is not mistaken for 0. */
export function toJsonEntry(e: NormalizedEntry) {
  return {
    malId: e.malId,
    title: e.title,
    mediaKind: e.mediaKind,
    status: e.status,
    score: e.scoreKnown === false ? null : e.score,
    progress: e.progress,
    progressVolumes: e.progressVolumes,
    repeatCount: e.repeatCount,
    priority: e.priority,
    startDate: e.startDate,
    finishDate: e.finishDate,
    notes: e.notes,
    customLists: e.customLists,
  };
}

export function* jsonExportChunks(input: JsonExportInput): Generator<string> {
  const entries = entriesForKind(input.entries, input.kind);
  yield "{\n";
  yield `  "format": ${JSON.stringify(JSON_EXPORT_FORMAT)},\n`;
  yield `  "version": ${JSON_EXPORT_VERSION},\n`;
  yield `  "service": ${JSON.stringify(input.service)},\n`;
  yield `  "kind": ${JSON.stringify(input.kind)},\n`;
  yield `  "username": ${JSON.stringify(input.username)},\n`;
  yield `  "exportedAt": ${JSON.stringify(input.exportedAt.toISOString())},\n`;
  yield `  "count": ${entries.length},\n`;
  yield '  "entries": [';
  for (let i = 0; i < entries.length; i++) {
    const body = JSON.stringify(toJsonEntry(entries[i]), null, 2)
      .split("\n")
      .map((line) => `    ${line}`)
      .join("\n");
    yield `${i > 0 ? "," : ""}\n${body}`;
  }
  yield entries.length > 0 ? "\n  ]\n}\n" : "]\n}\n";
}

export function buildJsonExport(input: JsonExportInput): string {
  return [...jsonExportChunks(input)].join("");
}
