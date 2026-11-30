import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAdminStats } from "@/lib/adminStats";
import AdminStats from "@/components/AdminStats";
import AdminUsers from "@/components/AdminUsers";
import LocaleSettings from "@/components/LocaleSettings";
import IntegrationsForm from "@/components/IntegrationsForm";
import SmtpForm from "@/components/SmtpForm";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isAdmin) redirect("/dashboard");

  const stats = await getAdminStats();

  return (
    <div className="flex flex-col gap-6">
      <AdminStats stats={stats} />
      <AdminUsers />
      <LocaleSettings />
      <IntegrationsForm />
      <SmtpForm />
    </div>
  );
}
