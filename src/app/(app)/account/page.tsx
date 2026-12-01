import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SYNC_SERVICES, type SyncServiceId } from "@/lib/constants";
import AccountForm from "@/components/AccountForm";
import ExportCard from "@/components/ExportCard";
import DeleteAccountCard from "@/components/DeleteAccountCard";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Only services that hold lists (never Logto), in the same order as SYNC_SERVICES.
  const connections = await prisma.serviceConnection.findMany({
    where: { userId: user.id, service: { in: [...SYNC_SERVICES] } },
    select: { service: true },
  });
  const connected = new Set(connections.map((c) => c.service));
  const exportable = SYNC_SERVICES.filter((s): s is SyncServiceId => connected.has(s));

  return (
    <div className="flex flex-col gap-6">
      <AccountForm
        displayName={user.displayName}
        email={user.email}
        hasPassword={user.passwordHash !== null}
      />
      <ExportCard services={exportable} />
      <DeleteAccountCard hasPassword={user.passwordHash !== null} />
    </div>
  );
}
