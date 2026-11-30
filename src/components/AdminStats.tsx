"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Accordion, AccordionItem, Card, CardBody, CardHeader, Chip, Progress } from "@heroui/react";
import {
  Activity,
  CircleCheck,
  CircleX,
  Clock,
  Database,
  HeartPulse,
  Hand,
  KeyRound,
  ListChecks,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  SkipForward,
  Timer,
  TriangleAlert,
  Check,
  UserPlus,
  Users,
} from "lucide-react";
import { SERVICE_LABELS, SYNC_SERVICES } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";
import type { AdminStats as AdminStatsData, DayCount, SignupPeriod, WeekCount } from "@/lib/adminStats";

const ENTRY_KEYS = [
  { key: "created", icon: Plus },
  { key: "updated", icon: Pencil },
  { key: "unchanged", icon: Check },
  { key: "skipped", icon: SkipForward },
] as const;

const ICON = { size: 16, strokeWidth: 1.75, "aria-hidden": true } as const;

export default function AdminStats({ stats }: { stats: AdminStatsData }) {
  const t = useTranslations("admin");
  const format = useFormatter();
  const { users, connections, sources, runs, entries } = stats;

  const finishedCount = runs.total - (runs.perStatus.running ?? 0);
  const successPct = runs.successRate === null ? null : Math.round(runs.successRate * 100);

  const dayLabel = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });
  const dateTime = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : t("health.never");

  const bucketLabels = [
    { key: "0", label: t("connections.bucket.zero"), count: connections.usersWithN[0] },
    { key: "1", label: t("connections.bucket.one"), count: connections.usersWithN[1] },
    { key: "2", label: t("connections.bucket.two"), count: connections.usersWithN[2] },
    { key: "3+", label: t("connections.bucket.many"), count: connections.usersWithN["3+"] },
  ];

  const topSkip = stats.topSkipReasons;

  const summarize = (data: DayCount[]) => {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    const peak = data.reduce((best, d) => (d.count > best.count ? d : best), data[0] ?? { date: "", count: 0 });
    return t("charts.summary", { total, date: peak.date ? dayLabel(peak.date) : "—", peak: peak.count });
  };

  const reg = stats.registrations;
  const weekLabel = (weekStart: string) => dayLabel(weekStart);
  const weekTotal = reg.perWeek.reduce((sum, w) => sum + w.count, 0);
  const weekPeak = reg.perWeek.reduce((best, w) => (w.count > best.count ? w : best), reg.perWeek[0] ?? { weekStart: "", count: 0 });
  const weekSummary = t("charts.summary", {
    total: weekTotal,
    date: weekPeak.weekStart ? weekLabel(weekPeak.weekStart) : "—",
    peak: weekPeak.count,
  });
  const changeHint = (period: SignupPeriod) =>
    period.change === null
      ? t("registrations.noBaseline")
      : t("registrations.change", {
          change: format.number(period.change, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 0 }),
        });
  const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
  const percentLabel = (value: number | null) => (value === null ? "—" : t("registrations.percent", { value }));
  const methodRows = [
    {
      key: "password",
      label: t("registrations.methods.password"),
      count: reg.methods.password,
      color: "primary" as const,
    },
    {
      key: "provider",
      label: t("registrations.methods.provider"),
      count: reg.methods.provider,
      color: "secondary" as const,
    },
  ];
  const methodTotal = reg.methods.password + reg.methods.provider;
  const conversionRows = [
    { key: "connected", label: t("registrations.conversion.connected"), count: reg.conversion.withConnection },
    { key: "synced", label: t("registrations.conversion.synced"), count: reg.conversion.withSyncRun },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-default-500">{t("subtitle")}</p>
      </div>

      {/* KPI */}
      <section aria-label={t("kpi.label")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Users} label={t("kpi.users")} value={users.total} hint={t("kpi.usersHint", { week: users.last7d, month: users.last30d })} />
        <KpiCard
          icon={RefreshCw}
          label={t("kpi.autoSync")}
          value={sources.autoSyncCount}
          hint={t("kpi.autoSyncHint", { total: users.total })}
        />
        <KpiCard icon={Activity} label={t("kpi.runs")} value={runs.last24h} hint={t("kpi.runsHint", { total: runs.total })} />
        <KpiCard
          icon={CircleCheck}
          label={t("kpi.success")}
          value={successPct === null ? "—" : `${successPct}%`}
          hint={t("kpi.successHint", { count: finishedCount })}
          footer={
            <Progress
              aria-label={t("kpi.success")}
              value={successPct ?? 0}
              color="success"
              size="sm"
              className="mt-1"
            />
          }
        />
      </section>

      {/* Charts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          icon={UserPlus}
          title={t("charts.signups")}
          subtitle={t("charts.period")}
          data={users.signupsPerDay}
          barClass="bg-primary"
          label={t("charts.signupsLabel")}
          summary={summarize(users.signupsPerDay)}
          firstLabel={dayLabel(users.signupsPerDay[0]?.date ?? "")}
          lastLabel={dayLabel(users.signupsPerDay.at(-1)?.date ?? "")}
          emptyText={t("charts.empty")}
        />
        <ChartCard
          icon={Activity}
          title={t("charts.runs")}
          subtitle={t("charts.period")}
          data={runs.runsPerDay}
          barClass="bg-success"
          label={t("charts.runsLabel")}
          summary={summarize(runs.runsPerDay)}
          firstLabel={dayLabel(runs.runsPerDay[0]?.date ?? "")}
          lastLabel={dayLabel(runs.runsPerDay.at(-1)?.date ?? "")}
          emptyText={t("charts.empty")}
        />
      </section>

      {/* Registrations */}
      <section aria-labelledby="admin-registrations-heading" className="flex flex-col gap-3">
        <SectionTitle id="admin-registrations-heading" icon={UserPlus} title={t("registrations.title")} />
        <p className="text-sm text-default-500">{t("registrations.subtitle")}</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard icon={UserPlus} label={t("registrations.today")} value={reg.signups.today.count} hint={changeHint(reg.signups.today)} />
          <KpiCard icon={UserPlus} label={t("registrations.last7d")} value={reg.signups.last7d.count} hint={changeHint(reg.signups.last7d)} />
          <KpiCard icon={UserPlus} label={t("registrations.last30d")} value={reg.signups.last30d.count} hint={changeHint(reg.signups.last30d)} />
          <KpiCard icon={Users} label={t("registrations.allTime")} value={reg.signups.allTime} hint={t("registrations.allTimeHint")} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <WeeklySignupsChart
              title={t("registrations.weekly")}
              subtitle={t("registrations.weeklySubtitle")}
              label={t("registrations.weeklyLabel")}
              data={reg.perWeek}
              total={weekTotal}
              summary={weekSummary}
              formatWeek={weekLabel}
              emptyText={t("registrations.weeklyEmpty")}
            />
          </div>
          <div className="flex flex-col gap-4">
            <Card className="border border-divider bg-content1 shadow-none">
              <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
                <SectionTitle id="admin-methods-heading" icon={Users} title={t("registrations.methods.title")} />
              </CardHeader>
              <CardBody className="gap-4 px-5 pb-5 pt-4">
                {methodRows.map((row) => {
                  const pct = percentOf(row.count, methodTotal);
                  return (
                    <div key={row.key} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span>{row.label}</span>
                        <span className="font-medium tabular-nums">
                          {row.count} <span className="text-default-500">· {percentLabel(pct)}</span>
                        </span>
                      </div>
                      <Progress aria-label={row.label} value={pct ?? 0} color={row.color} size="sm" />
                    </div>
                  );
                })}
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-default-500">
                    {t("registrations.providerServices")}
                  </p>
                  {reg.methods.provider === 0 ? (
                    <p className="text-sm text-default-500">{t("registrations.noProviders")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {SYNC_SERVICES.filter((s) => (reg.providerServices[s] ?? 0) > 0).map((s) => (
                        <Chip key={s} size="sm" variant="flat" startContent={<ProviderIcon service={s} size={13} />}>
                          {SERVICE_LABELS[s]} <span className="tabular-nums">{reg.providerServices[s]}</span>
                        </Chip>
                      ))}
                      {reg.providerUnknown > 0 && (
                        <Chip size="sm" variant="bordered">
                          {t("registrations.unknownService")} <span className="tabular-nums">{reg.providerUnknown}</span>
                        </Chip>
                      )}
                    </div>
                  )}
                  {/* Approximation: the service is the user's source account, not necessarily their sign-in provider. */}
                  <p className="text-xs text-default-500">{t("registrations.providerNote")}</p>
                </div>
              </CardBody>
            </Card>
            <Card className="border border-divider bg-content1 shadow-none">
              <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
                <SectionTitle id="admin-conversion-heading" icon={Activity} title={t("registrations.conversion.title")} />
                <p className="text-sm text-default-500">{t("registrations.conversion.subtitle")}</p>
              </CardHeader>
              <CardBody className="gap-4 px-5 pb-5 pt-4">
                {conversionRows.map((row) => {
                  const pct = percentOf(row.count, reg.conversion.total);
                  return (
                    <div key={row.key} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span>{row.label}</span>
                        <span className="font-medium tabular-nums">{percentLabel(pct)}</span>
                      </div>
                      <Progress aria-label={row.label} value={pct ?? 0} color="success" size="sm" />
                      <p className="text-xs text-default-500">
                        {t("registrations.conversion.of", { count: row.count, total: reg.conversion.total })}
                      </p>
                    </div>
                  );
                })}
              </CardBody>
            </Card>
          </div>
        </div>
      </section>

      {/* Services */}
      <section aria-labelledby="admin-services-heading" className="flex flex-col gap-3">
        <SectionTitle id="admin-services-heading" icon={Plug} title={t("services.title")} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SYNC_SERVICES.map((service) => {
            const name = SERVICE_LABELS[service];
            const dest = entries.perDestinationService[service];
            const connCount = connections.perService[service] ?? 0;
            const sourceCount = sources.perService[service] ?? 0;
            return (
              <Card key={service} className="h-full border border-divider bg-content1 shadow-none">
                <CardHeader className="flex items-center gap-3 px-5 pt-5">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-default-100 text-foreground"
                  >
                    <ProviderIcon service={service} size={22} />
                  </span>
                  <span className="font-medium">{name}</span>
                </CardHeader>
                <CardBody className="gap-4 px-5 pb-5 pt-4">
                  <div className="flex flex-wrap gap-2">
                    <Chip size="sm" variant="flat" startContent={<Plug {...ICON} />}>
                      {t("services.connections", { count: connCount })}
                    </Chip>
                    <Chip size="sm" variant="flat" startContent={<KeyRound {...ICON} />}>
                      {t("services.sources", { count: sourceCount })}
                    </Chip>
                  </div>
                  <p className="text-xs font-medium uppercase tracking-wide text-default-500">
                    {t("entries.title")}
                  </p>
                  <dl className="flex flex-col divide-y divide-divider rounded-medium bg-default-100 px-3">
                    {ENTRY_KEYS.map(({ key, icon: Icon }) => (
                      <div key={key} className="flex h-10 items-center justify-between gap-3">
                        <dt className="flex items-center gap-2 text-sm text-default-500">
                          <Icon {...ICON} size={14} />
                          {t(`entries.${key}`)}
                        </dt>
                        <dd className="text-sm font-semibold tabular-nums">{dest?.[key] ?? 0}</dd>
                      </div>
                    ))}
                  </dl>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Connections + totals */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="border border-divider bg-content1 shadow-none">
          <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
            <SectionTitle id="admin-connections-heading" icon={KeyRound} title={t("connections.title")} />
            <p className="text-sm text-default-500">{t("connections.subtitle")}</p>
          </CardHeader>
          <CardBody className="gap-4 px-5 pb-5 pt-4">
            <ul className="flex flex-col gap-2" aria-label={t("connections.subtitle")}>
              {bucketLabels.map((bucket) => (
                <li
                  key={bucket.key}
                  className="flex items-center justify-between gap-3 rounded-medium bg-default-100 px-3 py-2 text-sm"
                >
                  <span>{bucket.label}</span>
                  <span className="font-semibold tabular-nums">
                    {t("connections.users", { count: bucket.count })}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Chip
                size="sm"
                variant="flat"
                color={connections.tokensExpired > 0 ? "danger" : "default"}
                startContent={<CircleX {...ICON} />}
              >
                {t("connections.tokensExpired", { count: connections.tokensExpired })}
              </Chip>
              <Chip
                size="sm"
                variant="flat"
                color={connections.tokensExpiringSoon > 0 ? "warning" : "default"}
                startContent={<Clock {...ICON} />}
              >
                {t("connections.tokensSoon", { count: connections.tokensExpiringSoon })}
              </Chip>
            </div>
          </CardBody>
        </Card>

        <Card className="border border-divider bg-content1 shadow-none">
          <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
            <SectionTitle id="admin-entries-heading" icon={ListChecks} title={t("entries.title")} />
            <p className="text-sm text-default-500">{t("entries.subtitle")}</p>
          </CardHeader>
          <CardBody className="px-5 pb-5 pt-4">
            <dl className="grid grid-cols-2 gap-2">
              {ENTRY_KEYS.map(({ key, icon: Icon }) => (
                <div key={key} className="flex flex-col gap-1 rounded-medium bg-default-100 p-3">
                  <dt className="flex items-center gap-1.5 text-xs text-default-500">
                    <Icon {...ICON} size={14} />
                    {t(`entries.${key}`)}
                  </dt>
                  <dd className="text-2xl font-semibold tabular-nums">{entries[key]}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
      </section>

      {/* Skip reasons + failures */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="border border-divider bg-content1 shadow-none">
          <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
            <SectionTitle id="admin-skips-heading" icon={TriangleAlert} title={t("topSkip.title")} />
            <p className="text-sm text-default-500">{t("topSkip.sample", { count: 200 })}</p>
          </CardHeader>
          <CardBody className="px-5 pb-5 pt-4">
            {topSkip.length === 0 ? (
              <p className="text-sm text-default-500">{t("topSkip.empty")}</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {topSkip.map((item, index) => (
                  <li
                    key={`${index}-${item.reason}`}
                    className="flex items-start justify-between gap-3 rounded-medium bg-default-100 px-3 py-2"
                  >
                    <span className="min-w-0 break-words text-sm">{item.reason}</span>
                    <Chip size="sm" variant="flat" color="warning" className="shrink-0 tabular-nums">
                      {t("topSkip.count", { count: item.count })}
                    </Chip>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>

        <Card className="border border-divider bg-content1 shadow-none">
          <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
            <SectionTitle id="admin-failures-heading" icon={CircleX} title={t("failures.title")} />
          </CardHeader>
          <CardBody className="px-5 pb-5 pt-2">
            {stats.recentFailures.length === 0 ? (
              <p className="py-3 text-sm text-default-500">{t("failures.empty")}</p>
            ) : (
              <Accordion variant="light" selectionMode="multiple" className="px-0">
                <AccordionItem
                  key="failures"
                  aria-label={t("failures.summary", { count: stats.recentFailures.length })}
                  title={
                    <span className="text-sm font-medium">
                      {t("failures.summary", { count: stats.recentFailures.length })}
                    </span>
                  }
                >
                  <ul className="flex flex-col gap-2 pb-2">
                    {stats.recentFailures.map((failure, index) => (
                      <li
                        key={`${failure.startedAt}-${index}`}
                        className="flex min-w-0 flex-col gap-2 rounded-medium border border-divider p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-default-500">
                          <time dateTime={failure.startedAt}>{dateTime(failure.startedAt)}</time>
                          <Chip
                            size="sm"
                            variant="bordered"
                            startContent={
                              failure.trigger === "scheduled" ? <Clock {...ICON} size={12} /> : <Hand {...ICON} size={12} />
                            }
                          >
                            {t(`trigger.${failure.trigger === "scheduled" ? "scheduled" : "manual"}`)}
                          </Chip>
                        </div>
                        <p className="break-all text-sm font-medium">
                          {failure.userLabel}
                          {!failure.userEmail && (
                            <span className="ml-2 text-xs font-normal text-default-500">({t("noEmail")})</span>
                          )}
                        </p>
                        <p className="break-words text-sm text-danger">
                          {failure.errorMessage ?? t("failures.noMessage")}
                        </p>
                      </li>
                    ))}
                  </ul>
                </AccordionItem>
              </Accordion>
            )}
          </CardBody>
        </Card>
      </section>

      {/* Health */}
      <section aria-labelledby="admin-health-heading">
        <Card className="border border-divider bg-content1 shadow-none">
          <CardHeader className="flex items-center gap-3 px-5 pt-5">
            <SectionTitle id="admin-health-heading" icon={HeartPulse} title={t("health.title")} />
          </CardHeader>
          <CardBody className="px-5 pb-5 pt-4">
            <dl className="flex flex-col divide-y divide-divider">
              <HealthRow icon={Activity} label={t("health.lastRun")} value={dateTime(runs.lastRunAt)} />
              <HealthRow icon={RefreshCw} label={t("health.lastAutoRun")} value={dateTime(runs.lastAutoRunAt)} />
              <HealthRow
                icon={Timer}
                label={t("health.avgDuration")}
                value={
                  runs.avgDurationMs === null
                    ? t("health.noData")
                    : t("health.avgDurationValue", { seconds: format.number(runs.avgDurationMs / 1000, { maximumFractionDigits: 1 }) })
                }
              />
              {stats.dbSizeBytes !== null && (
                <HealthRow
                  icon={Database}
                  label={t("health.dbSize")}
                  value={t("health.dbSizeValue", {
                    megabytes: format.number(stats.dbSizeBytes / 1048576, { maximumFractionDigits: 1 }),
                  })}
                />
              )}
            </dl>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

function SectionTitle({ id, icon: Icon, title }: { id: string; icon: typeof Users; title: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2 font-medium">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      </span>
      {title}
    </h2>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  footer,
}: {
  icon: typeof Users;
  label: string;
  value: number | string;
  hint: string;
  footer?: React.ReactNode;
}) {
  return (
    <Card className="border border-divider bg-content1 shadow-none">
      <CardBody className="flex flex-col gap-2 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-default-500">{label}</span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <p className="text-xs text-default-500">{hint}</p>
        {footer}
      </CardBody>
    </Card>
  );
}

function HealthRow({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="flex items-center gap-2 text-sm text-default-500">
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
        {label}
      </dt>
      <dd className="text-sm font-medium tabular-nums break-words">{value}</dd>
    </div>
  );
}

/** Weekly signups as an inline SVG bar chart. Bars use currentColor, so the colour comes from text-primary. */
function WeeklySignupsChart({
  title,
  subtitle,
  label,
  data,
  total,
  summary,
  formatWeek,
  emptyText,
}: {
  title: string;
  subtitle: string;
  label: string;
  data: WeekCount[];
  total: number;
  summary: string;
  formatWeek: (weekStart: string) => string;
  emptyText: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const W = 120;
  const H = 100;
  const slot = data.length > 0 ? W / data.length : W;
  const barWidth = slot * 0.6;
  const first = data[0];
  const last = data[data.length - 1];

  return (
    <Card className="h-full border border-divider bg-content1 shadow-none">
      <CardHeader className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="flex flex-col gap-1">
          <SectionTitle id="admin-weekly-heading" icon={UserPlus} title={title} />
          <p className="text-sm text-default-500">{subtitle}</p>
        </div>
        <span className="shrink-0 text-lg font-semibold tabular-nums">{total}</span>
      </CardHeader>
      <CardBody className="flex flex-col px-5 pb-5 pt-4">
        {total === 0 ? (
          <p className="flex min-h-40 flex-1 items-center justify-center text-sm text-default-500">{emptyText}</p>
        ) : (
          <>
            <div className="relative min-h-48 flex-1 border-b border-divider">
            <svg
              role="img"
              aria-label={`${label}. ${summary}`}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              focusable="false"
              className="absolute inset-0 h-full w-full overflow-visible text-primary"
            >
              {data.map((d, i) => {
                const height = d.count > 0 ? Math.max((d.count / max) * H, 4) : 0;
                return (
                  <rect
                    key={d.weekStart}
                    x={i * slot + (slot - barWidth) / 2}
                    y={H - height}
                    width={barWidth}
                    height={height}
                    fill="currentColor"
                    className="transition-opacity hover:opacity-70"
                  >
                    <title>{`${formatWeek(d.weekStart)}: ${d.count}`}</title>
                  </rect>
                );
              })}
            </svg>
            </div>
            <ul className="sr-only">
              {data.map((d) => (
                <li key={d.weekStart}>{`${formatWeek(d.weekStart)}: ${d.count}`}</li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between text-xs text-default-500 tabular-nums">
              <span>{first ? formatWeek(first.weekStart) : ""}</span>
              <span>{last ? formatWeek(last.weekStart) : ""}</span>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function ChartCard({
  icon: Icon,
  title,
  subtitle,
  data,
  barClass,
  label,
  summary,
  firstLabel,
  lastLabel,
  emptyText,
}: {
  icon: typeof Users;
  title: string;
  subtitle: string;
  data: DayCount[];
  barClass: string;
  label: string;
  summary: string;
  firstLabel: string;
  lastLabel: string;
  emptyText: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <Card className="border border-divider bg-content1 shadow-none">
      <CardHeader className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="flex flex-col gap-1">
          <SectionTitle id={`chart-${title}`} icon={Icon} title={title} />
          <p className="text-sm text-default-500">{subtitle}</p>
        </div>
        <span className="shrink-0 text-lg font-semibold tabular-nums">{total}</span>
      </CardHeader>
      <CardBody className="px-5 pb-5 pt-4">
        {total === 0 ? (
          <p className="flex h-40 items-center justify-center text-sm text-default-500">{emptyText}</p>
        ) : (
          <>
            <div
              role="img"
              aria-label={`${label}. ${summary}`}
              className="flex h-40 items-end gap-[3px] border-b border-divider"
            >
              {data.map((d) => (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.count}`}
                  className="group flex h-full min-w-0 flex-1 items-end"
                >
                  <div
                    aria-hidden="true"
                    className={`w-full rounded-t-sm transition-opacity group-hover:opacity-70 ${barClass}`}
                    style={{ height: d.count > 0 ? `${Math.max((d.count / max) * 100, 4)}%` : "0%" }}
                  />
                </div>
              ))}
            </div>
            <p className="sr-only">{summary}</p>
            <div className="mt-2 flex justify-between text-xs text-default-500 tabular-nums">
              <span>{firstLabel}</span>
              <span>{lastLabel}</span>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
