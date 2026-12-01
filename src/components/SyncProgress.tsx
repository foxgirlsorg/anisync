"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { Card, CardBody, Chip, Link, Progress } from "@heroui/react";
import { Check, LoaderCircle, X } from "lucide-react";
import { SERVICE_LABELS, type ServiceId } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";
import type { DestinationProgress, ProgressSnapshot } from "@/lib/sync/progress";

/** `idle` means the server has no run to show for this user. */
export type SyncProgressStatus = "running" | "finished" | "failed" | "idle";

type Props = {
  /** Called once per status change, so the parent can lock the sync button and refresh server data. */
  onStatusChange?: (status: SyncProgressStatus) => void;
};

const POLL_INTERVAL_MS = 1000;

/** mm:ss, or more minutes than 59 when a run is long. */
function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

type StepState = "pending" | "running" | "done" | "failed";

function StepIcon({ state }: { state: StepState }) {
  const base = "flex h-6 w-6 shrink-0 items-center justify-center rounded-full";
  if (state === "done") {
    return (
      <span className={`${base} bg-success/15 text-success`}>
        <Check size={14} strokeWidth={2.25} aria-hidden="true" />
      </span>
    );
  }
  if (state === "running") {
    return (
      <span className={`${base} bg-primary/15 text-primary`}>
        <LoaderCircle size={14} strokeWidth={2.25} className="motion-safe:animate-spin" aria-hidden="true" />
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span className={`${base} bg-danger/15 text-danger`}>
        <X size={14} strokeWidth={2.25} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className={`${base} bg-default-100`}>
      <span className="h-1.5 w-1.5 rounded-full bg-default-400" />
    </span>
  );
}

const BAR_COLOR: Record<StepState, "primary" | "success" | "danger" | "default"> = {
  pending: "default",
  running: "primary",
  done: "success",
  failed: "danger",
};

type StepRowProps = {
  service: ServiceId;
  name: string;
  state: StepState;
  time: string;
  detail: string;
  failedText?: string;
  percent: number;
  indeterminate: boolean;
};

function StepRow({ service, name, state, time, detail, failedText, percent, indeterminate }: StepRowProps) {
  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <StepIcon state={state} />
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-default-100 text-foreground"
        >
          <ProviderIcon service={service} size={14} />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
        <span className="shrink-0 font-mono text-xs tabular-nums text-default-500">{time}</span>
      </div>
      <div className="flex flex-col gap-1.5 pl-9">
        <p className="text-sm text-default-500">{detail}</p>
        {failedText && <p className="text-sm text-danger">{failedText}</p>}
        <Progress
          aria-label={name}
          size="sm"
          color={BAR_COLOR[state]}
          value={percent}
          isIndeterminate={indeterminate}
        />
      </div>
    </li>
  );
}

function percentOf(d: DestinationProgress): number {
  if (d.state === "done") return 100;
  if (d.total <= 0) return 0;
  return Math.min(100, Math.round((d.processed / d.total) * 100));
}

export default function SyncProgress({ onStatusChange }: Props) {
  const t = useTranslations("dashboard.syncProgress");
  // undefined until the first answer arrives; null when the server has no run for this user.
  const [snapshot, setSnapshot] = useState<ProgressSnapshot | null | undefined>(undefined);
  const [now, setNow] = useState(0);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastReported: SyncProgressStatus | null = null;

    const report = (status: SyncProgressStatus) => {
      if (status === lastReported) return;
      lastReported = status;
      onStatusRef.current?.(status);
    };

    async function poll() {
      let keepPolling = true;
      try {
        const res = await fetch("/api/sync/progress", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { progress: ProgressSnapshot | null };
        if (!active) return;
        const progress = data.progress;
        setSnapshot(progress);
        setNow(Date.now());
        if (!progress) {
          report("idle");
          keepPolling = false;
        } else if (progress.status === "running") {
          report("running");
        } else {
          report(progress.status === "failed" ? "failed" : "finished");
          keepPolling = false;
        }
      } catch {
        // A failed poll is retried on the next tick; the last snapshot stays on screen meanwhile.
      }
      if (active && keepPolling) timer = setTimeout(poll, POLL_INTERVAL_MS);
    }

    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!snapshot) return null;

  const running = snapshot.status === "running";
  const failed = snapshot.status === "failed";
  const elapsed = formatElapsed((snapshot.finishedAt ?? now) - snapshot.startedAt);
  const title = running ? t("title") : failed ? t("titleFailed") : t("titleDone");
  const chipKey = running ? "running" : failed ? "failed" : "done";
  const chipColor = running ? "primary" : failed ? "danger" : "success";

  const { source } = snapshot;
  const sourceState: StepState = source.state === "done" ? "done" : source.state === "reading" ? "running" : "pending";
  const sourceTime =
    source.startedAt !== null ? formatElapsed((source.finishedAt ?? now) - source.startedAt) : "";
  const sourceDetail =
    source.state === "done"
      ? t("source.read", { count: source.entries ?? 0 })
      : source.state === "reading"
        ? t("source.reading")
        : t("waiting");

  return (
    <section aria-labelledby="sync-progress-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="sync-progress-heading" className="font-medium">
              {title}
            </h2>
            <span aria-live="polite" className="inline-flex">
              <Chip size="sm" variant="flat" color={chipColor}>
                {t(`chip.${chipKey}`)}
              </Chip>
            </span>
            <span className="ml-auto text-sm text-default-500 tabular-nums">
              {t("elapsed")} <span className="font-mono">{elapsed}</span>
            </span>
          </div>

          <ol className="flex flex-col gap-4">
            <StepRow
              service={source.service}
              name={t("source.label", { service: SERVICE_LABELS[source.service] })}
              state={sourceState}
              time={sourceTime}
              detail={sourceDetail}
              percent={sourceState === "done" ? 100 : 0}
              indeterminate={sourceState === "running"}
            />

            {snapshot.destinations.map((d) => {
              const counts = [
                t("counts.created", { count: d.created }),
                t("counts.updated", { count: d.updated }),
                t("counts.unchanged", { count: d.unchanged }),
                t("counts.skipped", { count: d.skipped }),
              ].join(" · ");
              const processed = t("processed", { processed: d.processed, total: d.total });
              const detail = d.state === "pending" ? t("waiting") : d.noChanges ? t("noChanges") : `${counts} · ${processed}`;
              const startedAt = d.startedAt;
              return (
                <StepRow
                  key={d.service}
                  service={d.service}
                  name={SERVICE_LABELS[d.service]}
                  state={d.state}
                  time={startedAt !== null ? formatElapsed((d.finishedAt ?? now) - startedAt) : ""}
                  detail={detail}
                  failedText={d.state === "failed" ? t("failed") : undefined}
                  percent={percentOf(d)}
                  indeterminate={d.state === "running" && d.total <= 0}
                />
              );
            })}
          </ol>

          {!running && (
            <div className="flex justify-end">
              <Link as={NextLink} href="/dashboard/history" size="sm" color="primary" className="font-medium">
                {t("viewHistory")}
              </Link>
            </div>
          )}
        </CardBody>
      </Card>
    </section>
  );
}
