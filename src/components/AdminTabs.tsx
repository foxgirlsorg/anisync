"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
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

  return (
    <nav aria-label={t("adminSection")} className="-mx-4 overflow-x-auto px-4 md:hidden">
      <ul className="flex w-max gap-2">
        {adminLinks.map(({ href, key, icon: Icon }) => {
          const active = isAdminLinkActive(pathname, href);
          return (
            <li key={href}>
              <NextLink
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-9 items-center gap-2 rounded-full border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active ? "border-primary/40 bg-primary/15 text-primary" : "border-divider text-default-600"
                }`}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                {t(`adminLinks.${key}`)}
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
