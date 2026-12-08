import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { startSync, SyncAlreadyRunningError } from "@/lib/sync/engine";
import { handleApiError } from "@/lib/apiError";
import { createLogger } from "@/lib/logger";

const log = createLogger("sync");

export async function POST() {
  try {
    const user = await requireUser();
    // Returns as soon as the run row exists. The sync itself keeps running in this process;
    // the dashboard follows it through GET /api/sync/progress.
    const { runId, completion } = await startSync(user.id, "manual");
    completion.catch((err: unknown) => {
      log.error("background sync ended with an error", { runId, error: (err as Error).message });
    });
    return NextResponse.json({ runId });
  } catch (err) {
    if (err instanceof SyncAlreadyRunningError) {
      // Stable code so the client can show its own localized text; `error` is the English fallback.
      return NextResponse.json({ error: err.message, code: "SYNC_ALREADY_RUNNING" }, { status: 409 });
    }
    return handleApiError(err);
  }
}
