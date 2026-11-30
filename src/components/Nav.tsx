import { getCurrentUser } from "@/lib/auth";
import NavClient, { type NavLinkItem } from "@/components/NavClient";
import BottomTabs from "@/components/BottomTabs";

export default async function Nav() {
  const user = await getCurrentUser();

  const links: NavLinkItem[] = user
    ? [
        { href: "/dashboard", key: "dashboard" },
        { href: "/dashboard/sync", key: "sync" },
        { href: "/dashboard/history", key: "history" },
        ...(user.isAdmin ? [{ href: "/admin", key: "admin" as const }] : []),
      ]
    : [];

  return (
    <>
      <NavClient
        links={links}
        isLoggedIn={!!user}
        displayName={user ? (user.displayName || user.email || "?") : ""}
      />
      {user && <BottomTabs links={links} />}
    </>
  );
}
