import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { runSync, SyncAlreadyRunningError } from "@/lib/sync/engine";
import { handleApiError } from "@/lib/apiError";

export async function POST() {
  try {
    const user = await requireUser();
    const runId = await runSync(user.id, "manual");
    return NextResponse.json({ runId });
  } catch (err) {
    if (err instanceof SyncAlreadyRunningError) {
      // Stable code so the client can show its own localized text; `error` is the English fallback.
      return NextResponse.json({ error: err.message, code: "SYNC_ALREADY_RUNNING" }, { status: 409 });
    }
    return handleApiError(err);
  }
}
