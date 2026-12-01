import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import HistoryList, { type HistoryRun } from "@/components/HistoryList";
import type { SkippedEntry } from "@/components/SkippedList";

export default async function HistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const runs = await prisma.syncRun.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    take: 20,
    include: { results: true },
  });

  // Plain, serialisable props for the client list (Dates become ISO strings).
  const history: HistoryRun[] = runs.map((run) => ({
    id: run.id,
    trigger: run.trigger,
    status: run.status,
    startedAt: run.startedAt.toISOString(),
    errorMessage: run.errorMessage,
    results: run.results.map((r) => ({
      id: r.id,
      destinationService: r.destinationService,
      created: r.created,
      updated: r.updated,
      unchanged: r.unchanged,
      skipped: r.skipped,
      skippedEntries: r.skippedEntries ? (JSON.parse(r.skippedEntries) as SkippedEntry[]) : [],
    })),
  }));

  return <HistoryList runs={history} />;
}
