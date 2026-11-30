import { prisma } from "@/lib/db";
import { activeRunWindowStart } from "@/lib/sync/engine";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sync run history older than this is deleted. SyncRunResult rows go with their run (ON DELETE CASCADE). */
export const RUN_RETENTION_MS = 90 * DAY_MS;
export const MAINTENANCE_INTERVAL_MS = DAY_MS;
/** First cleanup happens this long after startup, so a boot is not slowed by it. */
export const MAINTENANCE_STARTUP_DELAY_MS = 5 * 60 * 1000;

export const STALE_RUN_MESSAGE =
  "Marked as failed: the run never finished (the process stopped or restarted while it was running).";

/** Runs that started before this instant are deleted. */
export function retentionCutoff(now: Date): Date {
  return new Date(now.getTime() - RUN_RETENTION_MS);
}

/**
 * Marks "running" runs that are older than the active window as errors. Such a run can only be
 * left behind by a crashed process, and it would otherwise block that user's future syncs.
 * Returns how many rows were changed.
 */
export async function recoverStaleRuns(now: Date = new Date()): Promise<number> {
  const result = await prisma.syncRun.updateMany({
    where: { status: "running", startedAt: { lt: activeRunWindowStart(now) } },
    data: { status: "error", finishedAt: now, errorMessage: STALE_RUN_MESSAGE },
  });
  return result.count;
}

/** Deletes old sync runs and password reset tokens that are expired or already used. */
export async function cleanupOldData(now: Date = new Date()): Promise<{ runs: number; tokens: number }> {
  const runs = await prisma.syncRun.deleteMany({ where: { startedAt: { lt: retentionCutoff(now) } } });
  const tokens = await prisma.passwordResetToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
  });
  return { runs: runs.count, tokens: tokens.count };
}
