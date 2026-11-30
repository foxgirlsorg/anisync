"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Tab, Tabs } from "@heroui/react";
import { LayoutDashboard, Mail, Plug, Users, type LucideIcon } from "lucide-react";

export type AdminLinkKey = "overview" | "users" | "integrations" | "settings";

export const adminLinks: { href: string; key: AdminLinkKey; icon: LucideIcon }[] = [
  { href: "/admin", key: "overview", icon: LayoutDashboard },
  { href: "/admin/users", key: "users", icon: Users },
  { href: "/admin/integrations", key: "integrations", icon: Plug },
  { href: "/admin/settings", key: "settings", icon: Mail },
];

export function isAdminLinkActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === href : pathname.startsWith(href);
}

/** Admin section switcher for small screens; on desktop the sidebar lists the same pages. */
export default function AdminTabs() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  // "" matches no tab, keeping the Tabs controlled when the path is outside the admin section.
  const activeKey = adminLinks.find((l) => isAdminLinkActive(pathname, l.href))?.href ?? "";

  return (
    <Tabs
      variant="underlined"
      aria-label={t("adminSection")}
      selectedKey={activeKey}
      className="md:hidden"
      classNames={{
        tabList: "w-full gap-4 border-b border-divider p-0 overflow-x-auto flex-nowrap",
        tab: "h-11 px-1 w-auto shrink-0",
        cursor: "w-full bg-primary",
        tabContent: "text-sm group-data-[selected=true]:text-primary",
      }}
    >
      {adminLinks.map(({ href, key, icon: Icon }) => (
        <Tab
          key={href}
          href={href}
          title={
            <span className="flex items-center gap-2">
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {t(`adminLinks.${key}`)}
            </span>
          }
        />
      ))}
    </Tabs>
  );
}
