import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SYNC_SERVICES } from "@/lib/constants";
import { configuredServices } from "@/lib/settings";
import { userLabel } from "@/lib/displayName";
import DashboardClient from "@/components/DashboardClient";
import type { SkippedEntry } from "@/components/SkippedList";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ connection?: string; service?: string; code?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [connections, config, latest, configured] = await Promise.all([
    // Sign-in-only providers (Logto) are not sync accounts, so they are never listed or counted here.
    prisma.serviceConnection.findMany({ where: { userId: user.id, service: { in: [...SYNC_SERVICES] } } }),
    prisma.syncConfig.findUnique({ where: { userId: user.id } }),
    prisma.syncRun.findFirst({
      where: { userId: user.id },
      orderBy: { startedAt: "desc" },
      include: { results: true },
    }),
    configuredServices(),
  ]);
  // Hide a service the admin has not set up, unless the user is already connected to it (so they can still disconnect).
  const connectedIds = new Set(connections.map((c) => c.service));
  const services = SYNC_SERVICES.filter((s) => configured.includes(s) || connectedIds.has(s));
  const params = await searchParams;

  // Plain, serialisable props for the client (same shape as the history list).
  const latestRun = latest
    ? {
        id: latest.id,
        status: latest.status,
        startedAt: latest.startedAt.toISOString(),
        errorMessage: latest.errorMessage,
        results: latest.results.map((r) => ({
          destinationService: r.destinationService,
          created: r.created,
          updated: r.updated,
          unchanged: r.unchanged,
          skipped: r.skipped,
          skippedEntries: r.skippedEntries ? (JSON.parse(r.skippedEntries) as SkippedEntry[]) : [],
        })),
      }
    : null;

  return (
    <DashboardClient
      name={userLabel(user)}
      services={services}
      connections={connections.map((c) => ({ service: c.service, externalUsername: c.externalUsername }))}
      sourceService={config?.sourceService ?? null}
      autoSyncEnabled={config?.autoSyncEnabled ?? false}
      latestRun={latestRun}
      callbackNotice={
        params.connection ? { status: params.connection as "connected" | "error", service: params.service, code: params.code } : null
      }
    />
  );
}
