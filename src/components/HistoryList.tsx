"use client";

import NextLink from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Alert, Button, Card, CardBody, CardHeader, Chip } from "@heroui/react";
import {
  Check,
  CircleCheck,
  CircleX,
  Clock,
  Hand,
  History,
  LayoutDashboard,
  Loader,
  Pencil,
  Plus,
  SkipForward,
} from "lucide-react";
import { SERVICE_LABELS, ServiceId } from "@/lib/constants";
import SkippedList, { type SkippedEntry } from "@/components/SkippedList";
import RunStats from "@/components/RunStats";

export type HistoryResult = {
  id: string;
  destinationService: string;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  skippedEntries: SkippedEntry[];
};

export type HistoryRun = {
  id: string;
  trigger: string;
  status: string;
  startedAt: string;
  errorMessage: string | null;
  results: HistoryResult[];
};

const STATUS_STYLE: Record<string, { color: "success" | "danger" | "primary"; icon: typeof CircleCheck }> = {
  success: { color: "success", icon: CircleCheck },
  error: { color: "danger", icon: CircleX },
  running: { color: "primary", icon: Loader },
};

const TRIGGER_ICON: Record<string, typeof Hand> = {
  manual: Hand,
  scheduled: Clock,
};

export default function HistoryList({ runs }: { runs: HistoryRun[] }) {
  const t = useTranslations("history");
  const format = useFormatter();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-default-500">{t("subtitle")}</p>
      </div>

      {runs.length === 0 && (
        <Card className="border border-dashed border-divider bg-content1 shadow-none">
          <CardBody className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
              <History size={26} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="flex max-w-sm flex-col gap-1">
              <h2 className="font-semibold">{t("empty.title")}</h2>
              <p className="text-sm text-default-500">{t("empty.body")}</p>
            </div>
            <Button
              as={NextLink}
              href="/dashboard"
              color="primary"
              startContent={<LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />}
            >
              {t("empty.cta")}
            </Button>
          </CardBody>
        </Card>
      )}

      {runs.map((run) => {
        const status = STATUS_STYLE[run.status] ?? STATUS_STYLE.running;
        const StatusIcon = status.icon;
        const TriggerIcon = TRIGGER_ICON[run.trigger] ?? Hand;
        const startedAt = new Date(run.startedAt);

        return (
          <Card key={run.id} className="border border-divider bg-content1 shadow-none">
            <CardHeader className="flex flex-col items-start gap-2 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Chip
                  size="sm"
                  variant="flat"
                  color={status.color}
                  startContent={
                    <StatusIcon
                      size={14}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className={run.status === "running" ? "animate-spin motion-reduce:animate-none" : undefined}
                    />
                  }
                >
                  {t(`status.${run.status in STATUS_STYLE ? run.status : "running"}`)}
                </Chip>
                <Chip
                  size="sm"
                  variant="bordered"
                  startContent={<TriggerIcon size={14} strokeWidth={1.75} aria-hidden="true" />}
                >
                  {t(`trigger.${run.trigger in TRIGGER_ICON ? run.trigger : "manual"}`)}
                </Chip>
              </div>
              <time dateTime={run.startedAt} className="text-xs text-default-500">
                {format.dateTime(startedAt, { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </CardHeader>

            <CardBody className="gap-4 px-5 pb-5 pt-4">
              {run.errorMessage && (
                <Alert color="danger" variant="faded" title={t("errorTitle")} description={run.errorMessage} />
              )}

              {run.results.length > 0 && <RunStats results={run.results} showDestinations={false} />}

              {run.results.map((result) => {
                const service = SERVICE_LABELS[result.destinationService as ServiceId] ?? result.destinationService;
                const hasSkipped = result.skipped > 0;
                const stats = [
                  { key: "created", value: result.created, icon: Plus, highlight: false },
                  { key: "updated", value: result.updated, icon: Pencil, highlight: false },
                  { key: "unchanged", value: result.unchanged, icon: Check, highlight: false },
                  { key: "skipped", value: result.skipped, icon: SkipForward, highlight: hasSkipped },
                ] as const;

                return (
                  <div key={result.id} className="flex flex-col gap-3 rounded-medium border border-divider p-4">
                    <span className="text-sm font-medium">{service}</span>

                    <div className="grid grid-cols-2 gap-2">
                      {stats.map((stat) => {
                        const Icon = stat.icon;
                        return (
                          <div
                            key={stat.key}
                            className={`flex flex-col gap-1 rounded-medium p-3 ${
                              stat.highlight ? "bg-warning/15 text-warning" : "bg-default-100 text-default-500"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs">
                              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                              {t(`stats.${stat.key}`)}
                            </span>
                            <span
                              className={`text-2xl font-semibold tabular-nums ${
                                stat.highlight ? "text-warning" : "text-foreground"
                              }`}
                            >
                              {stat.value}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {result.skippedEntries.length > 0 && (
                      <div>
                        <SkippedList entries={result.skippedEntries} service={service} />
                      </div>
                    )}
                  </div>
                );
              })}
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
