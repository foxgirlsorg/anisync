import { getAdminStats } from "@/lib/adminStats";
import AdminStats from "@/components/AdminStats";

export default async function AdminPage() {
  const stats = await getAdminStats();
  return <AdminStats stats={stats} />;
}
