import type { NormalizedEntry } from "@/lib/providers/types";
import { universalToTenPointInt } from "@/lib/scoreConvert";
import { entriesForKind, type ExportKind } from "@/lib/export/types";

/**
 * MyAnimeList import/export XML (the format MAL's own "Import" tool reads).
 * Pure: no I/O. `malXmlChunks` yields the document in pieces so the route can stream
 * large lists; `buildMalXml` joins them for callers that want a string.
 */

export type MalXmlInput = {
  entries: NormalizedEntry[];
  kind: ExportKind;
  /** Shown as <user_name>. Optional; empty when unknown. */
  username: string | null;
};

// XML 1.0 forbids most C0 controls, U+FFFE/U+FFFF, and unpaired surrogates. Dropping them keeps the file well-formed.
const ILLEGAL_XML_CHARS = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

const XML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** Escapes text for use as XML element content (and attribute values). */
export function escapeXml(value: string): string {
  return value.replace(ILLEGAL_XML_CHARS, "").replace(/[&<>"']/g, (ch) => XML_ENTITIES[ch]);
}

const NO_DATE = "0000-00-00";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function malDate(value: string | null): string {
  return value && ISO_DATE.test(value) ? value : NO_DATE;
}

/** MAL stores 0-10 integers; 0 means unrated. Entries whose score was not read are written as unrated. */
function malScore(entry: NormalizedEntry): number {
  if (entry.scoreKnown === false) return 0;
  return universalToTenPointInt(entry.score, "NEAREST");
}

function malPriority(priority: number): "LOW" | "MEDIUM" | "HIGH" {
  if (priority === 2) return "HIGH";
  if (priority === 1) return "MEDIUM";
  return "LOW";
}

const ANIME_STATUS: Record<NormalizedEntry["status"], string> = {
  CURRENT: "Watching",
  PLANNING: "Plan to Watch",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  PAUSED: "On-Hold",
  REPEATING: "Watching",
};

const MANGA_STATUS: Record<NormalizedEntry["status"], string> = {
  CURRENT: "Reading",
  PLANNING: "Plan to Read",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  PAUSED: "On-Hold",
  REPEATING: "Reading",
};

/** MAL keeps "rewatching"/"rereading" as a separate flag next to the status, not as a status. */
export function malStatusFor(kind: ExportKind, status: NormalizedEntry["status"]): { status: string; repeating: boolean } {
  const table = kind === "anime" ? ANIME_STATUS : MANGA_STATUS;
  return { status: table[status], repeating: status === "REPEATING" };
}

function el(name: string, value: string | number): string {
  return `    <${name}>${typeof value === "number" ? value : escapeXml(value)}</${name}>`;
}

function animeBlock(e: NormalizedEntry): string[] {
  const { status, repeating } = malStatusFor("anime", e.status);
  return [
    "  <anime>",
    el("series_animedb_id", e.malId),
    el("series_title", e.title),
    el("my_id", 0),
    el("my_watched_episodes", e.progress),
    el("my_start_date", malDate(e.startDate)),
    el("my_finish_date", malDate(e.finishDate)),
    el("my_score", malScore(e)),
    el("my_status", status),
    el("my_comments", e.notes ?? ""),
    el("my_times_watched", e.repeatCount),
    el("my_rewatching", repeating ? 1 : 0),
    el("my_rewatching_ep", repeating ? e.progress : 0),
    el("my_priority", malPriority(e.priority)),
    el("my_tags", e.customLists.join(",")),
    el("update_on_import", 1),
    "  </anime>",
  ];
}

function mangaBlock(e: NormalizedEntry): string[] {
  const { status, repeating } = malStatusFor("manga", e.status);
  return [
    "  <manga>",
    el("series_mangadb_id", e.malId),
    el("series_title", e.title),
    el("my_id", 0),
    el("my_read_volumes", e.progressVolumes ?? 0),
    el("my_read_chapters", e.progress),
    el("my_start_date", malDate(e.startDate)),
    el("my_finish_date", malDate(e.finishDate)),
    el("my_score", malScore(e)),
    el("my_status", status),
    el("my_comments", e.notes ?? ""),
    el("my_times_read", e.repeatCount),
    el("my_priority", malPriority(e.priority)),
    el("my_tags", e.customLists.join(",")),
    el("my_rereading", repeating ? 1 : 0),
    el("my_rereading_chap", repeating ? e.progress : 0),
    el("update_on_import", 1),
    "  </manga>",
  ];
}

const TOTAL_TAGS: Record<ExportKind, { total: string; byStatus: [string, string][] }> = {
  anime: {
    total: "user_total_anime",
    byStatus: [
      ["Watching", "user_total_watching"],
      ["Completed", "user_total_completed"],
      ["On-Hold", "user_total_onhold"],
      ["Dropped", "user_total_dropped"],
      ["Plan to Watch", "user_total_plantowatch"],
    ],
  },
  manga: {
    total: "user_total_manga",
    byStatus: [
      ["Reading", "user_total_reading"],
      ["Completed", "user_total_completed"],
      ["On-Hold", "user_total_onhold"],
      ["Dropped", "user_total_dropped"],
      ["Plan to Read", "user_total_plantoread"],
    ],
  },
};

function myInfo(kind: ExportKind, entries: NormalizedEntry[], username: string | null): string[] {
  const tags = TOTAL_TAGS[kind];
  const counts = new Map<string, number>();
  for (const e of entries) {
    const { status } = malStatusFor(kind, e.status);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return [
    "  <myinfo>",
    el("user_name", username ?? ""),
    el("user_export_type", kind === "anime" ? 1 : 2),
    el(tags.total, entries.length),
    ...tags.byStatus.map(([status, name]) => el(name, counts.get(status) ?? 0)),
    "  </myinfo>",
  ];
}

/** Yields the document in order: prolog and myinfo, one block per entry, then the closing tag. */
export function* malXmlChunks(input: MalXmlInput): Generator<string> {
  const entries = entriesForKind(input.entries, input.kind);
  const block = input.kind === "anime" ? animeBlock : mangaBlock;

  yield '<?xml version="1.0" encoding="UTF-8" ?>\n<myanimelist>\n';
  yield myInfo(input.kind, entries, input.username).join("\n") + "\n";
  for (const e of entries) {
    yield block(e).join("\n") + "\n";
  }
  yield "</myanimelist>\n";
}

export function buildMalXml(input: MalXmlInput): string {
  return [...malXmlChunks(input)].join("");
}
