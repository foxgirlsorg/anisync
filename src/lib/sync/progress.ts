import type { ServiceId } from "@/lib/constants";

/**
 * In-process progress of the most recent sync per user, shown on the dashboard while it runs.
 *
 * The store lives in memory of the web process that started the run. Nothing here touches the
 * database, and nothing here may throw into a sync: callers wrap calls in their own try/catch.
 * Finished runs are kept for `FINISHED_RETENTION_MS` and then dropped on the next access.
 */

/** How long a finished run stays readable after it ends. */
export const FINISHED_RETENTION_MS = 5 * 60 * 1000;

export type ProgressRunStatus = "running" | "finished" | "failed";
export type SourceState = "pending" | "reading" | "done";
export type DestinationState = "pending" | "running" | "done" | "failed";
/** `success` and `partial` both end as "finished"; partial means some destinations failed. */
export type FinishStatus = "success" | "partial" | "failed";

export type LiveCounts = {
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
};

export type SourceProgress = {
  service: ServiceId;
  state: SourceState;
  entries: number | null;
  startedAt: number | null;
  finishedAt: number | null;
};

export type DestinationProgress = {
  service: ServiceId;
  state: DestinationState;
  total: number;
  processed: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  /** True when the destination was skipped because nothing changed since its last successful sync. */
  noChanges: boolean;
  startedAt: number | null;
  finishedAt: number | null;
};

/** Epoch milliseconds throughout, so the snapshot is plain JSON. */
export type ProgressSnapshot = {
  runId: string;
  startedAt: number;
  finishedAt: number | null;
  status: ProgressRunStatus;
  source: SourceProgress;
  destinations: DestinationProgress[];
};

type DestinationEntry = {
  service: ServiceId;
  state: DestinationState;
  total: number;
  /** Reference to the live result object of the running apply function, or null before it is attached. */
  live: LiveCounts | null;
  noChanges: boolean;
  startedAt: number | null;
  finishedAt: number | null;
};

export type RunEntry = {
  runId: string;
  startedAt: number;
  finishedAt: number | null;
  status: ProgressRunStatus;
  source: SourceProgress;
  destinations: DestinationEntry[];
};

export type ProgressStore = {
  startProgress(userId: string, runId: string, sourceService: ServiceId, destinations: ServiceId[]): void;
  setSourceState(userId: string, state: "reading" | "done", entryCount?: number): void;
  beginDestination(userId: string, service: ServiceId, total: number): void;
  attachLiveCounts(userId: string, service: ServiceId, counts: LiveCounts): void;
  finishDestination(userId: string, service: ServiceId, state: "done" | "failed", noChanges?: boolean): void;
  finishProgress(userId: string, status: FinishStatus): void;
  snapshotProgress(userId: string): ProgressSnapshot | null;
};

export type ProgressStoreOptions = {
  /** Clock in epoch milliseconds. Defaults to Date.now. */
  now?: () => number;
  retentionMs?: number;
  /** Backing map. Pass one that outlives the module (see sharedEntries) to survive dev reloads. */
  entries?: Map<string, RunEntry>;
};

export function createProgressStore(options: ProgressStoreOptions = {}): ProgressStore {
  const now = options.now ?? Date.now;
  const retentionMs = options.retentionMs ?? FINISHED_RETENTION_MS;
  const runs = options.entries ?? new Map<string, RunEntry>();

  /** Drops finished runs older than the retention window. Runs on every access. */
  function prune(): void {
    const cutoff = now() - retentionMs;
    for (const [userId, run] of runs) {
      if (run.status !== "running" && run.finishedAt !== null && run.finishedAt < cutoff) runs.delete(userId);
    }
  }

  function runFor(userId: string): RunEntry | undefined {
    prune();
    return runs.get(userId);
  }

  return {
    startProgress(userId, runId, sourceService, destinations) {
      prune();
      const startedAt = now();
      runs.set(userId, {
        runId,
        startedAt,
        finishedAt: null,
        status: "running",
        source: { service: sourceService, state: "pending", entries: null, startedAt: null, finishedAt: null },
        destinations: destinations.map((service) => ({
          service,
          state: "pending",
          total: 0,
          live: null,
          noChanges: false,
          startedAt: null,
          finishedAt: null,
        })),
      });
    },

    setSourceState(userId, state, entryCount) {
      const run = runFor(userId);
      if (!run) return;
      const at = now();
      if (state === "reading") {
        run.source.state = "reading";
        run.source.startedAt = at;
      } else {
        run.source.state = "done";
        run.source.finishedAt = at;
        run.source.entries = entryCount ?? null;
      }
    },

    beginDestination(userId, service, total) {
      const run = runFor(userId);
      if (!run) return;
      let dest = run.destinations.find((d) => d.service === service);
      if (!dest) {
        dest = { service, state: "pending", total: 0, live: null, noChanges: false, startedAt: null, finishedAt: null };
        run.destinations.push(dest);
      }
      dest.state = "running";
      dest.total = total;
      dest.startedAt = now();
    },

    attachLiveCounts(userId, service, counts) {
      const dest = runFor(userId)?.destinations.find((d) => d.service === service);
      if (dest) dest.live = counts;
    },

    finishDestination(userId, service, state, noChanges = false) {
      const dest = runFor(userId)?.destinations.find((d) => d.service === service);
      if (!dest) return;
      dest.state = state;
      dest.noChanges = noChanges;
      dest.finishedAt = now();
    },

    finishProgress(userId, status) {
      const run = runFor(userId);
      if (!run || run.status !== "running") return;
      const at = now();
      // Whatever was still running when the run ended did not complete.
      for (const dest of run.destinations) {
        if (dest.state === "running") {
          dest.state = "failed";
          dest.finishedAt = at;
        }
      }
      run.status = status === "failed" ? "failed" : "finished";
      run.finishedAt = at;
    },

    snapshotProgress(userId) {
      const run = runFor(userId);
      if (!run) return null;
      return {
        runId: run.runId,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        status: run.status,
        source: { ...run.source },
        destinations: run.destinations.map((d) => {
          const counts = d.live ?? { created: 0, updated: 0, unchanged: 0, skipped: 0 };
          return {
            service: d.service,
            state: d.state,
            total: d.total,
            processed: counts.created + counts.updated + counts.unchanged + counts.skipped,
            created: counts.created,
            updated: counts.updated,
            unchanged: counts.unchanged,
            skipped: counts.skipped,
            noChanges: d.noChanges,
            startedAt: d.startedAt,
            finishedAt: d.finishedAt,
          };
        }),
      };
    },
  };
}

const GLOBAL_KEY = "__anisyncSyncProgress";

/**
 * The run map is stored on globalThis so that a Next.js dev-mode module reload keeps the
 * progress of a run that is still in flight, instead of silently forgetting it.
 */
function sharedEntries(): Map<string, RunEntry> {
  const g = globalThis as unknown as Record<string, Map<string, RunEntry> | undefined>;
  if (!g[GLOBAL_KEY]) g[GLOBAL_KEY] = new Map<string, RunEntry>();
  return g[GLOBAL_KEY];
}

const store = createProgressStore({ entries: sharedEntries() });

export const startProgress = store.startProgress;
export const setSourceState = store.setSourceState;
export const beginDestination = store.beginDestination;
export const attachLiveCounts = store.attachLiveCounts;
export const finishDestination = store.finishDestination;
export const finishProgress = store.finishProgress;
export const snapshotProgress = store.snapshotProgress;
