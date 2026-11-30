import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { checkDeleteUser, checkDemoteUser } from "@/lib/adminUserGuards";

export const ADMIN_USERS_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USERS_MAX_PAGE_SIZE = 50;

export const ADMIN_USER_SORTS = ["createdAt_desc", "createdAt_asc"] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

export type AdminUserRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  isAdmin: boolean;
  /** True for the admin viewing the list. */
  isSelf: boolean;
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
  /** Admins across the whole site, so the UI can disable actions that the server would refuse. */
  adminCount: number;
};

export type ListAdminUsersParams = {
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: AdminUserSort;
  /** The signed-in admin; used to mark their own row. */
  actorId?: string;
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

  const [total, adminCount, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: { isAdmin: true } }),
    prisma.user.findMany({
      where,
      // id as a tiebreaker keeps pages stable when two users share a createdAt.
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, email: true, displayName: true, isAdmin: true, createdAt: true },
    }),
  ]);

  if (rows.length === 0) return { users: [], total, page, pageSize, adminCount };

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
      isSelf: row.id === params.actorId,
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

  return { users, total, page, pageSize, adminCount };
}

/** Failure with a stable code (mapped to an i18n message in the UI) and the HTTP status to return. */
export class AdminUserError extends Error {
  constructor(
    readonly code: "notFound" | "emailTaken" | "cannotDeleteSelf" | "cannotDemoteSelf" | "lastAdmin",
    readonly status: 403 | 404 | 409
  ) {
    super(code);
  }
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Changes a user's email. The caller has already validated the address. Uniqueness is enforced by the index too. */
export async function updateAdminUserEmail(targetId: string, email: string) {
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!target) throw new AdminUserError("notFound", 404);
  const taken = await prisma.user.findFirst({ where: { email, NOT: { id: targetId } }, select: { id: true } });
  if (taken) throw new AdminUserError("emailTaken", 409);
  try {
    return await prisma.user.update({
      where: { id: targetId },
      data: { email },
      select: { id: true, email: true },
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AdminUserError("emailTaken", 409);
    throw err;
  }
}

/**
 * Promotes or demotes a user. Demotion re-counts admins inside a serializable transaction so two
 * concurrent demotions cannot both leave the site without an admin.
 */
export async function setAdminUserRole(actorId: string, targetId: string, isAdmin: boolean) {
  return prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, isAdmin: true } });
      if (!target) throw new AdminUserError("notFound", 404);
      if (!isAdmin) {
        const adminCount = await tx.user.count({ where: { isAdmin: true } });
        const guard = checkDemoteUser({ actorId, targetId, targetIsAdmin: target.isAdmin, adminCount });
        if (!guard.ok) throw new AdminUserError(guard.code, guard.status);
      }
      return tx.user.update({
        where: { id: targetId },
        data: { isAdmin },
        select: { id: true, isAdmin: true },
      });
    },
    { isolationLevel: "Serializable" }
  );
}

/** Deletes a user. Connections, sync settings, runs and reset tokens go with it (onDelete: Cascade). */
export async function deleteAdminUser(actorId: string, targetId: string) {
  await prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, isAdmin: true } });
      if (!target) throw new AdminUserError("notFound", 404);
      const adminCount = await tx.user.count({ where: { isAdmin: true } });
      const guard = checkDeleteUser({ actorId, targetId, targetIsAdmin: target.isAdmin, adminCount });
      if (!guard.ok) throw new AdminUserError(guard.code, guard.status);
      await tx.user.delete({ where: { id: targetId } });
    },
    { isolationLevel: "Serializable" }
  );
}
