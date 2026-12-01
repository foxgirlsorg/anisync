import NavClient, { type NavLinkItem } from "@/components/NavClient";
import BottomTabs from "@/components/BottomTabs";
import Sidebar from "@/components/Sidebar";
import { userLabel } from "@/lib/displayName";

type NavUser = { displayName: string | null; email: string | null; isAdmin: boolean };

/**
 * Signed out: the top bar. Signed in: a sidebar from md up, and below md a slim top bar plus bottom tabs.
 */
export default function Nav({ user }: { user: NavUser | null }) {
  const links: NavLinkItem[] = user
    ? [
        { href: "/dashboard", key: "dashboard" },
        { href: "/dashboard/sync", key: "sync" },
        { href: "/dashboard/history", key: "history" },
        ...(user.isAdmin ? [{ href: "/admin", key: "admin" as const }] : []),
      ]
    : [];
  const name = user ? userLabel(user) || "?" : "";

  if (!user) return <NavClient isLoggedIn={false} displayName="" />;

  return (
    <>
      <Sidebar links={links.filter((l) => l.key !== "admin")} isAdmin={user.isAdmin} displayName={name} />
      <NavClient isLoggedIn displayName={name} className="md:hidden" />
      <BottomTabs links={links} />
    </>
  );
}
