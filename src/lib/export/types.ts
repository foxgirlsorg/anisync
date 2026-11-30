import type { NormalizedEntry } from "@/lib/providers/types";

export const EXPORT_KINDS = ["anime", "manga"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const EXPORT_FORMATS = ["xml", "json"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export function isExportKind(value: string | null): value is ExportKind {
  return value !== null && (EXPORT_KINDS as readonly string[]).includes(value);
}

export function isExportFormat(value: string | null): value is ExportFormat {
  return value !== null && (EXPORT_FORMATS as readonly string[]).includes(value);
}

/** Keeps only the entries of the requested kind, so a mixed list can never leak into the wrong file. */
export function entriesForKind(entries: NormalizedEntry[], kind: ExportKind): NormalizedEntry[] {
  const mediaKind = kind === "anime" ? "ANIME" : "MANGA";
  return entries.filter((e) => e.mediaKind === mediaKind);
}
