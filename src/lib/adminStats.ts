import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { SYNC_SERVICES, SyncServiceId } from "@/lib/constants";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The admin dashboard is a read-only overview, so a minute of staleness is acceptable. */
const STATS_CACHE_TTL_MS = 60 * 1000;
const SERIES_DAYS = 30;
const SKIP_SAMPLE_RUNS = 200;
const TOP_SKIP_REASONS = 8;
const RECENT_FAILURES = 5;
const ERROR_MAX_CHARS = 200;

const WEEK_MS = 7 * DAY_MS;
const WEEK_SERIES_COUNT = 12;

export type DayCount = { date: string; count: number };
export type WeekCount = { weekStart: string; count: number };
export type SignupPeriod = { count: number; previous: number; change: number | null };

export type RegistrationStats = {
  signups: {
    /** Today so far (UTC) against the same elapsed time yesterday. */
    today: SignupPeriod;
    /** Last 7 days against the 7 days before. */
    last7d: SignupPeriod;
    /** Last 30 days against the 30 days before. */
    last30d: SignupPeriod;
    allTime: number;
  };
  /** Signups per ISO week (Monday start, UTC) for the last 12 weeks, oldest first. */
  perWeek: WeekCount[];
  methods: { password: number; provider: number };
  /**
   * Provider-registered users per service. Approximation: the service is the user's
   * SyncConfig.sourceService, which is not necessarily the provider they signed up with.
   */
  providerServices: Record<string, number>;
  /** Provider-registered users with no source service set. */
  providerUnknown: number;
  conversion: {
    total: number;
    withConnection: number;
    withSyncRun: number;
  };
};

export type AdminStats = {
  users: {
    total: number;
    last7d: number;
    last30d: number;
    admins: number;
    withNoConnections: number;
    signupsPerDay: DayCount[];
  };
  connections: {
    perService: Record<string, number>;
    usersWithN: { 0: number; 1: number; 2: number; "3+": number };
    tokensExpired: number;
    tokensExpiringSoon: number;
  };
  sources: {
    perService: Record<string, number>;
    autoSyncCount: number;
  };
  runs: {
    total: number;
    perStatus: Record<string, number>;
    perTrigger: Record<string, number>;
    last24h: number;
    successRate: number | null;
    runsPerDay: DayCount[];
    avgDurationMs: number | null;
    lastRunAt: string | null;
    lastAutoRunAt: string | null;
  };
  entries: {
    created: number;
    updated: number;
    unchanged: number;
    skipped: number;
    perDestinationService: Record<string, { created: number; updated: number; unchanged: number; skipped: number }>;
  };
  topSkipReasons: { reason: string; count: number }[];
  recentFailures: {
    startedAt: string;
    userEmail: string | null;
    userLabel: string;
    trigger: string;
    errorMessage: string | null;
  }[];
  registrations: RegistrationStats;
  dbSizeBytes: number | null;
};

/** Returns the UTC day key (YYYY-MM-DD) for a date. */
function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Builds `days` consecutive UTC-day buckets ending today, each counted from `dates`. */
function bucketByDay(dates: Date[], days: number, now: Date): DayCount[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(dayKey(new Date(now.getTime() - i * DAY_MS)));
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const d of dates) {
    const k = dayKey(d);
    if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return keys.map((date) => ({ date, count: counts.get(date) ?? 0 }));
}

/** Monday 00:00 UTC of the ISO week containing `date`. */
function mondayOf(date: Date): Date {
  const d = new Date(date.getTime());
  d.setUTCHours(0, 0, 0, 0);
  const offset = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - offset * DAY_MS);
}

/** Buckets dates into the last `WEEK_SERIES_COUNT` ISO weeks, oldest first, empty weeks included. */
function bucketByWeek(dates: Date[], now: Date): WeekCount[] {
  const first = mondayOf(now).getTime() - (WEEK_SERIES_COUNT - 1) * WEEK_MS;
  const keys: string[] = [];
  for (let i = 0; i < WEEK_SERIES_COUNT; i++) keys.push(dayKey(new Date(first + i * WEEK_MS)));
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const d of dates) {
    const k = dayKey(mondayOf(d));
    if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return keys.map((weekStart) => ({ weekStart, count: counts.get(weekStart) ?? 0 }));
}

/** Relative change against the previous period, or null when there is no baseline. */
function changeOf(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

/**
 * Registration breakdown. Every figure is a count or groupBy; the only JS work is the
 * weekly bucketing over `signupRows`, which already covers the 12-week window.
 */
async function getRegistrationStats(now: Date, signupRows: Date[], userTotal: number): Promise<RegistrationStats> {
  const todayStart = new Date(now.getTime());
  todayStart.setUTCHours(0, 0, 0, 0);
  // Same elapsed time yesterday, so a partial day is compared with a partial day.
  const yesterdaySoFarEnd = new Date(now.getTime() - DAY_MS);
  const yesterdayStart = new Date(todayStart.getTime() - DAY_MS);
  const start7d = new Date(now.getTime() - 7 * DAY_MS);
  const start14d = new Date(now.getTime() - 14 * DAY_MS);
  const start30d = new Date(now.getTime() - 30 * DAY_MS);
  const start60d = new Date(now.getTime() - 60 * DAY_MS);

  const [
    todayCount,
    yesterdayCount,
    count7d,
    prev7dCount,
    count30d,
    prev30dCount,
    passwordCount,
    providerCount,
    providerGroups,
    usersWithConnection,
    usersWithSyncRun,
  ] = await Promise.all([
    prisma.user.count({ where: { createdAt: { gte: todayStart } } }),
    prisma.user.count({ where: { createdAt: { gte: yesterdayStart, lt: yesterdaySoFarEnd } } }),
    prisma.user.count({ where: { createdAt: { gte: start7d } } }),
    prisma.user.count({ where: { createdAt: { gte: start14d, lt: start7d } } }),
    prisma.user.count({ where: { createdAt: { gte: start30d } } }),
    prisma.user.count({ where: { createdAt: { gte: start60d, lt: start30d } } }),
    prisma.user.count({ where: { passwordHash: { not: null } } }),
    prisma.user.count({ where: { passwordHash: null } }),
    prisma.syncConfig.groupBy({
      by: ["sourceService"],
      where: { sourceService: { not: null }, user: { passwordHash: null } },
      _count: { _all: true },
    }),
    prisma.user.count({ where: { connections: { some: { service: { in: [...SYNC_SERVICES] } } } } }),
    prisma.user.count({ where: { syncRuns: { some: {} } } }),
  ]);

  const todayPeriod = {
    count: todayCount,
    previous: yesterdayCount,
    change: changeOf(todayCount, yesterdayCount),
  };
  const providerServices = Object.fromEntries(
    SYNC_SERVICES.map((s) => [s, providerGroups.find((g) => g.sourceService === s)?._count._all ?? 0])
  ) as Record<SyncServiceId, number>;
  const providerKnown = Object.values(providerServices).reduce((sum, n) => sum + n, 0);

  return {
    signups: {
      today: todayPeriod,
      last7d: { count: count7d, previous: prev7dCount, change: changeOf(count7d, prev7dCount) },
      last30d: { count: count30d, previous: prev30dCount, change: changeOf(count30d, prev30dCount) },
      allTime: userTotal,
    },
    perWeek: bucketByWeek(signupRows, now),
    methods: { password: passwordCount, provider: providerCount },
    providerServices,
    providerUnknown: Math.max(0, providerCount - providerKnown),
    conversion: {
      total: userTotal,
      withConnection: usersWithConnection,
      withSyncRun: usersWithSyncRun,
    },
  };
}

function toRecord<T extends string>(rows: { key: T; count: number }[]): Record<string, number> {
  return Object.fromEntries(rows.map((r) => [r.key, r.count]));
}

/** Parses a stored skippedEntries JSON string, returning only well-formed entries. Never throws. */
function parseSkipReasons(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const reasons: string[] = [];
    for (const entry of parsed) {
      if (entry && typeof entry === "object" && typeof (entry as { reason?: unknown }).reason === "string") {
        reasons.push((entry as { reason: string }).reason);
      }
    }
    return reasons;
  } catch {
    return [];
  }
}

/** SQLite-only: database size in bytes via PRAGMA. Returns null on any other provider or on failure. */
async function readSqliteSize(): Promise<number | null> {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) return null;
  try {
    const [pages, pageSize] = await Promise.all([
      prisma.$queryRawUnsafe<{ page_count: bigint | number }[]>("PRAGMA page_count"),
      prisma.$queryRawUnsafe<{ page_size: bigint | number }[]>("PRAGMA page_size"),
    ]);
    const count = Number(pages[0]?.page_count);
    const size = Number(pageSize[0]?.page_size);
    if (!Number.isFinite(count) || !Number.isFinite(size)) return null;
    return count * size;
  } catch {
    return null;
  }
}

let statsCache: { value: AdminStats; expiresAt: number } | null = null;
let statsInFlight: Promise<AdminStats> | null = null;

/**
 * Admin stats, cached in memory for STATS_CACHE_TTL_MS. Concurrent callers share one in-flight
 * computation. The cache is per process and is invalidated by TTL only.
 */
export async function getAdminStats(): Promise<AdminStats> {
  if (statsCache && statsCache.expiresAt > Date.now()) return statsCache.value;
  if (!statsInFlight) {
    statsInFlight = computeAdminStats()
      .then((value) => {
        statsCache = { value, expiresAt: Date.now() + STATS_CACHE_TTL_MS };
        return value;
      })
      .finally(() => {
        statsInFlight = null;
      });
  }
  return statsInFlight;
}

/**
 * How many users have exactly 1, exactly 2, or 3+ connected sync services, plus how many have at
 * least one. Done as one aggregate in the database: Prisma's count API cannot express "exactly N
 * related rows", and grouping per user shipped one row per connected user to the app.
 */
async function countUsersByConnectionCount(): Promise<{ one: number; two: number; threePlus: number; connected: number }> {
  const rows = await prisma.$queryRaw<{ one: unknown; two: unknown; three_plus: unknown; connected: unknown }[]>(
    Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN n = 1 THEN 1 ELSE 0 END), 0) AS one,
        COALESCE(SUM(CASE WHEN n = 2 THEN 1 ELSE 0 END), 0) AS two,
        COALESCE(SUM(CASE WHEN n >= 3 THEN 1 ELSE 0 END), 0) AS three_plus,
        COUNT(*) AS connected
      FROM (
        SELECT userId, COUNT(*) AS n
        FROM ServiceConnection
        WHERE service IN (${Prisma.join([...SYNC_SERVICES])})
        GROUP BY userId
      ) per_user
    `
  );
  const row = rows[0];
  return {
    one: Number(row?.one ?? 0),
    two: Number(row?.two ?? 0),
    threePlus: Number(row?.three_plus ?? 0),
    connected: Number(row?.connected ?? 0),
  };
}

async function computeAdminStats(): Promise<AdminStats> {
  const now = new Date();
  const start7d = new Date(now.getTime() - 7 * DAY_MS);
  const start24h = new Date(now.getTime() - DAY_MS);
  const seriesStart = new Date(now.getTime() - (SERIES_DAYS - 1) * DAY_MS);
  seriesStart.setUTCHours(0, 0, 0, 0);
  // Covers the 12-week registration series; the 30-day daily series is a subset of it.
  const weekSeriesStart = new Date(mondayOf(now).getTime() - (WEEK_SERIES_COUNT - 1) * WEEK_MS);
  const soonCutoff = new Date(now.getTime() + 7 * DAY_MS);

  const [
    userTotal,
    userLast7d,
    userLast30d,
    userAdmins,
    usersNoConnections,
    signupRows,
    connectionGroups,
    connectionsPerUser,
    tokensExpired,
    tokensExpiringSoon,
    sourceGroups,
    autoSyncCount,
    runTotal,
    runStatusGroups,
    runTriggerGroups,
    runsLast24h,
    runSeriesRows,
    lastRun,
    lastAutoRun,
    entryAggregate,
    entryByService,
    skipRows,
    failureRows,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: start7d } } }),
    prisma.user.count({ where: { createdAt: { gte: seriesStart } } }),
    prisma.user.count({ where: { isAdmin: true } }),
    prisma.user.count({ where: { connections: { none: {} } } }),
    prisma.user.findMany({ where: { createdAt: { gte: weekSeriesStart } }, select: { createdAt: true } }),
    prisma.serviceConnection.groupBy({ by: ["service"], where: { service: { in: [...SYNC_SERVICES] } }, _count: { _all: true } }),
    countUsersByConnectionCount(),
    prisma.serviceConnection.count({ where: { tokenExpiresAt: { lt: now } } }),
    prisma.serviceConnection.count({ where: { tokenExpiresAt: { gte: now, lt: soonCutoff } } }),
    prisma.syncConfig.groupBy({
      by: ["sourceService"],
      where: { sourceService: { not: null } },
      _count: { _all: true },
    }),
    prisma.syncConfig.count({ where: { autoSyncEnabled: true } }),
    prisma.syncRun.count(),
    prisma.syncRun.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.syncRun.groupBy({ by: ["trigger"], _count: { _all: true } }),
    prisma.syncRun.count({ where: { startedAt: { gte: start24h } } }),
    prisma.syncRun.findMany({
      where: { startedAt: { gte: seriesStart } },
      select: { startedAt: true, finishedAt: true, status: true },
    }),
    prisma.syncRun.findFirst({ orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
    prisma.syncRun.findFirst({
      where: { trigger: "scheduled" },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true },
    }),
    prisma.syncRunResult.aggregate({
      _sum: { created: true, updated: true, unchanged: true, skipped: true },
    }),
    prisma.syncRunResult.groupBy({
      by: ["destinationService"],
      _sum: { created: true, updated: true, unchanged: true, skipped: true },
    }),
    prisma.syncRunResult.findMany({
      where: { skippedEntries: { not: null } },
      orderBy: { syncRun: { startedAt: "desc" } },
      take: SKIP_SAMPLE_RUNS,
      select: { skippedEntries: true },
    }),
    prisma.syncRun.findMany({
      where: { status: "error" },
      orderBy: { startedAt: "desc" },
      take: RECENT_FAILURES,
      select: {
        startedAt: true,
        trigger: true,
        errorMessage: true,
        user: { select: { id: true, email: true, displayName: true } },
      },
    }),
  ]);

  // Users bucketed by how many services they have connected.
  const usersWithN = {
    0: Math.max(0, userTotal - connectionsPerUser.connected),
    1: connectionsPerUser.one,
    2: connectionsPerUser.two,
    "3+": connectionsPerUser.threePlus,
  };

  const perService = Object.fromEntries(
    SYNC_SERVICES.map((s) => [s, connectionGroups.find((g) => g.service === s)?._count._all ?? 0])
  ) as Record<SyncServiceId, number>;

  const sourceService = Object.fromEntries(
    SYNC_SERVICES.map((s) => [s, sourceGroups.find((g) => g.sourceService === s)?._count._all ?? 0])
  ) as Record<SyncServiceId, number>;

  // Run success rate covers finished runs only (anything that is not still running).
  const perStatus = toRecord(runStatusGroups.map((g) => ({ key: g.status, count: g._count._all })));
  const finished = Object.entries(perStatus)
    .filter(([status]) => status !== "running")
    .reduce((sum, [, count]) => sum + count, 0);
  const successRate = finished > 0 ? (perStatus.success ?? 0) / finished : null;

  // Average duration over finished runs in the 30-day window (computed in JS: Prisma cannot diff timestamps).
  let durationSum = 0;
  let durationCount = 0;
  for (const run of runSeriesRows) {
    if (run.finishedAt && run.status !== "running") {
      durationSum += run.finishedAt.getTime() - run.startedAt.getTime();
      durationCount++;
    }
  }

  // Per-destination totals and global totals.
  const entriesSums = entryAggregate._sum;
  const perDestinationService = Object.fromEntries(
    entryByService.map((g) => [
      g.destinationService,
      {
        created: g._sum.created ?? 0,
        updated: g._sum.updated ?? 0,
        unchanged: g._sum.unchanged ?? 0,
        skipped: g._sum.skipped ?? 0,
      },
    ])
  );

  // Top skip reasons from the most recent results.
  const reasonCounts = new Map<string, number>();
  for (const row of skipRows) {
    for (const reason of parseSkipReasons(row.skippedEntries)) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }
  }
  const topSkipReasons = [...reasonCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
    .slice(0, TOP_SKIP_REASONS);

  const recentFailures = failureRows.map((row) => ({
    startedAt: row.startedAt.toISOString(),
    userEmail: row.user.email,
    userLabel: row.user.email ?? row.user.displayName ?? row.user.id.slice(0, 8),
    trigger: row.trigger,
    errorMessage: row.errorMessage ? row.errorMessage.slice(0, ERROR_MAX_CHARS) : null,
  }));

  const signupDates = signupRows.map((r) => r.createdAt);
  const registrations = await getRegistrationStats(now, signupDates, userTotal);

  return {
    users: {
      total: userTotal,
      last7d: userLast7d,
      last30d: userLast30d,
      admins: userAdmins,
      withNoConnections: usersNoConnections,
      signupsPerDay: bucketByDay(signupDates, SERIES_DAYS, now),
    },
    connections: {
      perService,
      usersWithN,
      tokensExpired,
      tokensExpiringSoon,
    },
    sources: {
      perService: sourceService,
      autoSyncCount,
    },
    runs: {
      total: runTotal,
      perStatus,
      perTrigger: toRecord(runTriggerGroups.map((g) => ({ key: g.trigger, count: g._count._all }))),
      last24h: runsLast24h,
      successRate,
      runsPerDay: bucketByDay(
        runSeriesRows.map((r) => r.startedAt),
        SERIES_DAYS,
        now
      ),
      avgDurationMs: durationCount > 0 ? Math.round(durationSum / durationCount) : null,
      lastRunAt: lastRun?.startedAt.toISOString() ?? null,
      lastAutoRunAt: lastAutoRun?.startedAt.toISOString() ?? null,
    },
    entries: {
      created: entriesSums.created ?? 0,
      updated: entriesSums.updated ?? 0,
      unchanged: entriesSums.unchanged ?? 0,
      skipped: entriesSums.skipped ?? 0,
      perDestinationService,
    },
    topSkipReasons,
    recentFailures,
    registrations,
    dbSizeBytes: await readSqliteSize(),
  };
}
