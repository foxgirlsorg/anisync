"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Avatar, Dropdown, DropdownItem, DropdownMenu, DropdownSection, DropdownTrigger } from "@heroui/react";
import { ChevronsUpDown, Info, LogOut, UserRound } from "lucide-react";
import LanguageSwitch from "@/components/LanguageSwitch";
import { adminLinks, isAdminLinkActive } from "@/components/AdminTabs";
import { isNavActive, navIcons, type NavLinkItem } from "@/components/NavClient";

const linkClass = (active: boolean) =>
  `flex h-10 items-center gap-3 whitespace-nowrap rounded-medium px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${
    active ? "bg-primary/15 font-medium text-primary" : "text-default-600 hover:bg-default-100 hover:text-foreground"
  }`;

/** Desktop navigation for signed-in users. Hidden below md, where the top bar and bottom tabs take over. */
export default function Sidebar({
  links,
  isAdmin,
  displayName,
}: {
  links: NavLinkItem[];
  isAdmin: boolean;
  displayName: string;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 border-r border-divider bg-background px-3 py-4 md:flex">
      <NextLink href="/dashboard" className="px-3 pt-1 text-lg font-semibold tracking-tight text-foreground">
        Ani<span className="text-primary">Sync</span>
      </NextLink>

      <nav aria-label={t("tabsLabel")} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
        <ul className="flex flex-col gap-1">
          {links.map((l) => {
            const active = isNavActive(pathname, l.href);
            const Icon = navIcons[l.key];
            return (
              <li key={l.href}>
                <NextLink href={l.href} aria-current={active ? "page" : undefined} className={linkClass(active)}>
                  <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                  <span className="min-w-0 truncate">{t(`tabs.${l.key}`)}</span>
                </NextLink>
              </li>
            );
          })}
        </ul>

        {isAdmin && (
          <div className="flex flex-col gap-1">
            <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-default-500">{t("adminSection")}</p>
            <ul className="flex flex-col gap-1">
              {adminLinks.map(({ href, key, icon: Icon }) => {
                const active = isAdminLinkActive(pathname, href);
                return (
                  <li key={href}>
                    <NextLink href={href} aria-current={active ? "page" : undefined} className={linkClass(active)}>
                      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                      <span className="min-w-0 truncate">{t(`adminLinks.${key}`)}</span>
                    </NextLink>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="flex flex-col gap-1 border-t border-divider pt-3">
        <div className="px-1">
          <LanguageSwitch />
        </div>
        <Dropdown placement="top-start">
          <DropdownTrigger>
            <button
              type="button"
              aria-label={t("account")}
              className="flex h-12 w-full items-center gap-3 rounded-medium px-3 text-left outline-none transition-colors hover:bg-default-100 focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Avatar size="sm" name={displayName.charAt(0).toUpperCase()} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{displayName}</span>
              <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-default-500" />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={t("account")}
            onAction={(key) => {
              if (key === "account") router.push("/account");
              if (key === "about") router.push("/about");
              if (key === "logout") void logout();
            }}
          >
            <DropdownSection showDivider>
              <DropdownItem key="account" startContent={<UserRound size={16} aria-hidden="true" />}>
                {t("account")}
              </DropdownItem>
              <DropdownItem key="about" startContent={<Info size={16} aria-hidden="true" />}>
                {t("about")}
              </DropdownItem>
            </DropdownSection>
            <DropdownSection>
              <DropdownItem key="logout" color="danger" className="text-danger" startContent={<LogOut size={16} aria-hidden="true" />}>
                {t("logout")}
              </DropdownItem>
            </DropdownSection>
          </DropdownMenu>
        </Dropdown>
      </div>
    </aside>
  );
}
