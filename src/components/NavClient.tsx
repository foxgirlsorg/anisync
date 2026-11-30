"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Avatar,
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownSection,
  DropdownTrigger,
  Link,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
} from "@heroui/react";
import { History, Info, LayoutDashboard, LogIn, LogOut, RefreshCw, ShieldCheck, UserPlus, UserRound, type LucideIcon } from "lucide-react";
import LanguageSwitch from "@/components/LanguageSwitch";

export type NavLinkKey = "dashboard" | "sync" | "history" | "admin";
export type NavLinkItem = { href: string; key: NavLinkKey };

export const navIcons: Record<NavLinkKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  sync: RefreshCw,
  history: History,
  admin: ShieldCheck,
};

/** Dashboard matches only itself; every other link also matches its sub-pages. */
export function isNavActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

export default function NavClient({
  links,
  isLoggedIn,
  displayName,
}: {
  links: NavLinkItem[];
  isLoggedIn: boolean;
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
    <Navbar maxWidth="lg" position="sticky" isBordered isBlurred className="pt-[env(safe-area-inset-top)]">
      <NavbarBrand>
        <NextLink href={isLoggedIn ? "/dashboard" : "/"} className="font-semibold tracking-tight text-foreground">
          Ani<span className="text-primary">Sync</span>
        </NextLink>
      </NavbarBrand>

      {isLoggedIn && (
        <NavbarContent className="hidden gap-6 sm:flex" justify="start">
          {links.map((l) => {
            const active = isNavActive(pathname, l.href);
            const Icon = navIcons[l.key];
            return (
              <NavbarItem key={l.href} isActive={active}>
                <Link as={NextLink} href={l.href} aria-current={active ? "page" : undefined} size="sm" className="gap-1.5">
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  {t(l.key)}
                </Link>
              </NavbarItem>
            );
          })}
        </NavbarContent>
      )}

      <NavbarContent justify="end" className="items-center gap-1 sm:gap-2">
        <NavbarItem>
          <LanguageSwitch />
        </NavbarItem>

        {isLoggedIn ? (
          <NavbarItem>
            <Dropdown placement="bottom-end">
              <DropdownTrigger>
                <button
                  type="button"
                  aria-label={t("account")}
                  className="flex h-11 w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Avatar size="sm" name={displayName.charAt(0).toUpperCase()} aria-hidden="true" />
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
                <DropdownSection title={displayName} showDivider>
                  <DropdownItem key="account" startContent={<UserRound size={16} aria-hidden="true" />}>
                    {t("account")}
                  </DropdownItem>
                  <DropdownItem key="about" startContent={<Info size={16} aria-hidden="true" />}>
                    {t("about")}
                  </DropdownItem>
                </DropdownSection>
                <DropdownSection>
                  <DropdownItem
                    key="logout"
                    color="danger"
                    className="text-danger"
                    startContent={<LogOut size={16} aria-hidden="true" />}
                  >
                    {t("logout")}
                  </DropdownItem>
                </DropdownSection>
              </DropdownMenu>
            </Dropdown>
          </NavbarItem>
        ) : (
          <>
            <NavbarItem className="hidden sm:flex">
              <Button
                as={NextLink}
                href="/about"
                variant="light"
                size="sm"
                className="h-8 gap-1.5 px-3 text-sm font-medium"
                startContent={<Info size={16} strokeWidth={1.75} aria-hidden="true" />}
              >
                {t("about")}
              </Button>
            </NavbarItem>
            <NavbarItem>
              <Button
                as={NextLink}
                href="/login"
                variant="light"
                size="sm"
                className="h-8 gap-1.5 px-3 text-sm font-medium"
                startContent={<LogIn size={16} strokeWidth={1.75} aria-hidden="true" className="hidden sm:block" />}
              >
                {t("login")}
              </Button>
            </NavbarItem>
            <NavbarItem>
              <Button
                as={NextLink}
                href="/register"
                color="primary"
                size="sm"
                className="h-8 gap-1.5 px-3 text-sm font-medium"
                startContent={<UserPlus size={16} strokeWidth={1.75} aria-hidden="true" className="hidden sm:block" />}
              >
                {t("register")}
              </Button>
            </NavbarItem>
          </>
        )}
      </NavbarContent>
    </Navbar>
  );
}
