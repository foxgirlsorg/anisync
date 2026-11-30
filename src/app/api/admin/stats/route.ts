import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAdminStats } from "@/lib/adminStats";
import { handleApiError } from "@/lib/apiError";

export async function GET() {
  try {
    await requireAdmin();
    const stats = await getAdminStats();
    return NextResponse.json({
      // Legacy fields kept for existing consumers.
      userCount: stats.users.total,
      autoSyncCount: stats.sources.autoSyncCount,
      connectionCounts: stats.connections.perService,
      ...stats,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
