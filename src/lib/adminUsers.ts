import type { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";

export const ADMIN_USERS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USERS_MAX_PAGE_SIZE = 50;

export const ADMIN_USER_SORTS = ["createdAt_desc", "createdAt_asc"] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

export type AdminUserRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  isAdmin: boolean;
  createdAt: string;
  registrationMethod: "password" | "provider";
  /** Connected services. Tokens are never selected or returned. */
  connections: { service: string; externalUsername: string | null }[];
  sourceService: string | null;
  autoSyncEnabled: boolean;
  runCount: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
};

export type AdminUsersResult = {
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ListAdminUsersParams = {
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: AdminUserSort;
};

/**
 * Read-only admin user list. Page-level data is loaded with a fixed number of batched
 * queries keyed by the page's user ids, so the cost does not grow with the page size.
 *
 * `contains` is used without `mode: "insensitive"`, which sqlite and MySQL do not support.
 * Case folding then depends on the database: MySQL collations are case-insensitive, and
 * sqlite's LIKE folds ASCII only.
 */
export async function listAdminUsers(params: ListAdminUsersParams): Promise<AdminUsersResult> {
  const q = (params.q ?? "").trim();
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(
    ADMIN_USERS_MAX_PAGE_SIZE,
    Math.max(1, Math.floor(params.pageSize ?? ADMIN_USERS_DEFAULT_PAGE_SIZE))
  );
  const direction = params.sort === "createdAt_asc" ? "asc" : "desc";

  const where: Prisma.UserWhereInput = q
    ? { OR: [{ email: { contains: q } }, { displayName: { contains: q } }] }
    : {};

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      // id as a tiebreaker keeps pages stable when two users share a createdAt.
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, email: true, displayName: true, isAdmin: true, createdAt: true },
    }),
  ]);

  if (rows.length === 0) return { users: [], total, page, pageSize };

  const ids = rows.map((r) => r.id);
  const [passwordUsers, connections, syncConfigs, runCounts, lastRuns] = await Promise.all([
    // Only ids come back: the hash is filtered in SQL and never read.
    prisma.user.findMany({
      where: { id: { in: ids }, passwordHash: { not: null } },
      select: { id: true },
    }),
    prisma.serviceConnection.findMany({
      where: { userId: { in: ids } },
      orderBy: { service: "asc" },
      select: { userId: true, service: true, externalUsername: true },
    }),
    prisma.syncConfig.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, sourceService: true, autoSyncEnabled: true },
    }),
    prisma.syncRun.groupBy({
      by: ["userId"],
      where: { userId: { in: ids } },
      _count: { _all: true },
    }),
    // distinct on userId after ordering keeps each user's most recent run.
    prisma.syncRun.findMany({
      where: { userId: { in: ids } },
      orderBy: { startedAt: "desc" },
      distinct: ["userId"],
      select: { userId: true, startedAt: true, status: true },
    }),
  ]);

  const withPassword = new Set(passwordUsers.map((u) => u.id));
  const connectionsByUser = new Map<string, { service: string; externalUsername: string | null }[]>();
  for (const c of connections) {
    const list = connectionsByUser.get(c.userId) ?? [];
    list.push({ service: c.service, externalUsername: c.externalUsername });
    connectionsByUser.set(c.userId, list);
  }
  const configByUser = new Map(syncConfigs.map((c) => [c.userId, c]));
  const runCountByUser = new Map(runCounts.map((g) => [g.userId, g._count._all]));
  const lastRunByUser = new Map(lastRuns.map((r) => [r.userId, r]));

  const users: AdminUserRow[] = rows.map((row) => {
    const config = configByUser.get(row.id);
    const lastRun = lastRunByUser.get(row.id);
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      isAdmin: row.isAdmin,
      createdAt: row.createdAt.toISOString(),
      registrationMethod: withPassword.has(row.id) ? "password" : "provider",
      connections: connectionsByUser.get(row.id) ?? [],
      sourceService: config?.sourceService ?? null,
      autoSyncEnabled: config?.autoSyncEnabled ?? false,
      runCount: runCountByUser.get(row.id) ?? 0,
      lastRunAt: lastRun?.startedAt.toISOString() ?? null,
      lastRunStatus: lastRun?.status ?? null,
    };
  });

  return { users, total, page, pageSize };
}
