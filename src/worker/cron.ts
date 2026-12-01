import cron from "node-cron";
import { prisma } from "@/lib/db";
import { runSync, SyncAlreadyRunningError } from "@/lib/sync/engine";
import { createLogger } from "@/lib/logger";
import {
  cleanupOldData,
  MAINTENANCE_INTERVAL_MS,
  MAINTENANCE_STARTUP_DELAY_MS,
  recoverStaleRuns,
} from "@/worker/maintenance";

const log = createLogger("cron");

const CHECK_INTERVAL_CRON = "0 * * * *"; // hourly
const AUTO_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Set while a tick is in progress, so a slow tick is never overlapped by the next hourly one. */
let ticking = false;

async function tick() {
  if (ticking) {
    log.warn("tick skipped, the previous tick is still running");
    return;
  }
  ticking = true;
  try {
    const configs = await prisma.syncConfig.findMany({
      where: { autoSyncEnabled: true, sourceService: { not: null } },
    });
    log.info("tick", { autoSyncAccounts: configs.length });

    // One query for every user's latest scheduled run, instead of one query per account.
    const lastScheduled = await prisma.syncRun.groupBy({
      by: ["userId"],
      where: { trigger: "scheduled" },
      _max: { startedAt: true },
    });
    const lastStartByUser = new Map(lastScheduled.map((row) => [row.userId, row._max.startedAt]));

    // Sequential on purpose: one account at a time keeps provider rate limits and DB load predictable.
    for (const config of configs) {
      const lastStart = lastStartByUser.get(config.userId);
      const dueSince = lastStart ? Date.now() - lastStart.getTime() : Infinity;
      if (dueSince < AUTO_SYNC_INTERVAL_MS) continue;

      log.info("running scheduled sync", { userId: config.userId });
      try {
        await runSync(config.userId, "scheduled");
      } catch (err) {
        if (err instanceof SyncAlreadyRunningError) {
          log.info("scheduled sync skipped, a run is already active", { userId: config.userId });
          continue;
        }
        log.error("scheduled sync failed", { userId: config.userId, error: (err as Error).message });
      }
    }
  } finally {
    ticking = false;
  }
}

async function startup() {
  try {
    const recovered = await recoverStaleRuns();
    if (recovered > 0) log.warn("marked stale sync runs as failed", { count: recovered });
  } catch (err) {
    log.error("stale run recovery failed", { error: (err as Error).message });
  }
  await tick().catch((err) => log.error("initial tick failed", { error: (err as Error).message }));
}

function runMaintenance() {
  cleanupOldData()
    .then((removed) => log.info("cleanup finished", removed))
    .catch((err) => log.error("cleanup failed", { error: (err as Error).message }));
}

log.info("worker started, checking every hour for accounts due a 24h sync");
cron.schedule(CHECK_INTERVAL_CRON, () => {
  tick().catch((err) => log.error("tick failed", { error: (err as Error).message }));
});

// Run once at startup so a fresh deploy doesn't wait up to an hour. Recovery goes first so stale
// "running" rows cannot block the startup tick.
startup();

// Old-data cleanup: shortly after startup, then once a day.
setTimeout(runMaintenance, MAINTENANCE_STARTUP_DELAY_MS);
setInterval(runMaintenance, MAINTENANCE_INTERVAL_MS);
