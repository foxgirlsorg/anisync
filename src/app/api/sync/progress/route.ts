import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { snapshotProgress } from "@/lib/sync/progress";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json(
      { progress: snapshotProgress(user.id) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
