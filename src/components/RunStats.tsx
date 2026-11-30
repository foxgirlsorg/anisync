"use client";

import { useTranslations } from "next-intl";
import { SERVICE_LABELS, ServiceId } from "@/lib/constants";
import type { SkippedEntry } from "@/components/SkippedList";

export type RunStatsResult = {
  destinationService: string;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  skippedEntries: SkippedEntry[];
};

type Props = {
  results: RunStatsResult[];
  /** Hide the per-destination rows when the caller already shows them. */
  showDestinations?: boolean;
};

const COUNT_KEYS = ["created", "updated", "unchanged", "skipped"] as const;

/** Mirrors MAX_STORED_SKIPPED_ENTRIES in src/lib/sync/engine.ts (a server module, so it can't be imported here). */
const STORED_SKIPPED_LIMIT = 500;

function serviceLabel(service: string) {
  return SERVICE_LABELS[service as ServiceId] ?? service;
}

/** Groups skip reasons by their text, most frequent first. */
function groupReasons(entries: SkippedEntry[]) {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const reason = entry.reason.trim() || "-";
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export default function RunStats({ results, showDestinations = true }: Props) {
  const t = useTranslations("runStats");

  if (results.length === 0) {
    return <p className="text-sm text-default-500">{t("noResults")}</p>;
  }

  const totals = { created: 0, updated: 0, unchanged: 0, skipped: 0 };
  for (const r of results) {
    totals.created += r.created;
    totals.updated += r.updated;
    totals.unchanged += r.unchanged;
    totals.skipped += r.skipped;
  }

  const reasonSections = results
    .map((r) => {
      // When the stored list hit its cap, the missing entries were dropped on purpose, not unrecorded.
      const missing = Math.max(0, r.skipped - r.skippedEntries.length);
      const capped = r.skippedEntries.length >= STORED_SKIPPED_LIMIT;
      return {
        key: r.destinationService,
        service: serviceLabel(r.destinationService),
        reasons: groupReasons(r.skippedEntries),
        unrecorded: capped ? 0 : missing,
        notStored: capped ? missing : 0,
      };
    })
    .filter((section) => section.reasons.length > 0 || section.unrecorded > 0 || section.notStored > 0);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t("summaryLabel")}>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {COUNT_KEYS.map((key) => (
            <div
              key={key}
              className={`flex flex-col gap-0.5 rounded-medium p-3 ${
                key === "skipped" && totals.skipped > 0 ? "bg-warning/15" : "bg-default-100"
              }`}
            >
              <dt className="text-xs text-default-500">{t(`counts.${key}`)}</dt>
              <dd
                className={`text-lg font-semibold tabular-nums ${
                  key === "skipped" && totals.skipped > 0 ? "text-warning" : "text-foreground"
                }`}
              >
                {totals[key]}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {showDestinations && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{t("destinationsTitle")}</h3>
          <ul className="flex flex-col gap-2">
            {results.map((r) => (
              <li
                key={r.destinationService}
                className="flex flex-col gap-1 rounded-medium border border-divider px-3 py-2"
              >
                <span className="text-sm font-medium">{serviceLabel(r.destinationService)}</span>
                <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-500">
                  {COUNT_KEYS.map((key) => (
                    <div key={key} className="flex gap-1">
                      <dt>{t(`counts.${key}`)}</dt>
                      <dd className="font-medium tabular-nums text-foreground">{r[key]}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("reasonsTitle")}</h3>
        {reasonSections.length === 0 ? (
          <p className="text-sm text-default-500">{t("noSkipped")}</p>
        ) : (
          reasonSections.map((section) => (
            <div key={section.key} className="flex flex-col gap-1.5">
              {results.length > 1 && <span className="text-xs text-default-500">{section.service}</span>}
              <ul className="flex flex-col gap-1.5">
                {section.reasons.map(([reason, count]) => (
                  <li
                    key={reason}
                    className="flex items-start justify-between gap-3 rounded-medium bg-default-100 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 break-words">{reason}</span>
                    <span className="shrink-0 font-medium tabular-nums">{count}</span>
                  </li>
                ))}
                {section.unrecorded > 0 && (
                  <li className="flex items-start justify-between gap-3 rounded-medium bg-default-100 px-3 py-2 text-sm text-default-500">
                    <span className="min-w-0 break-words">{t("unrecorded")}</span>
                    <span className="shrink-0 font-medium tabular-nums">{section.unrecorded}</span>
                  </li>
                )}
                {section.notStored > 0 && (
                  <li className="flex items-start justify-between gap-3 rounded-medium bg-default-100 px-3 py-2 text-sm text-default-500">
                    <span className="min-w-0 break-words">{t("notStored", { count: section.notStored })}</span>
                    <span className="shrink-0 font-medium tabular-nums">{section.notStored}</span>
                  </li>
                )}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
