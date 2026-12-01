"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Avatar,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownSection,
  DropdownTrigger,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
} from "@heroui/react";
import { ChevronDown, History, Info, LayoutDashboard, LogOut, RefreshCw, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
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

/** The landing page's links, in its order, with the same anchors and labels (landing.nav). */
const guestLinks = [
  { href: "/#app", key: "features", menu: true },
  { href: "/#features", key: "rules", menu: false },
  { href: "/#faq", key: "questions", menu: false },
  { href: "/#architecture", key: "hosting", menu: false },
] as const;

/** A text link with the landing's underline that draws in from the left on hover and focus. */
const guestLinkClass =
  "relative inline-flex h-9 flex-none items-center gap-1 whitespace-nowrap rounded-lg px-3 text-[15px] font-medium text-[#ededed] transition-colors " +
  "after:absolute after:inset-x-3 after:-bottom-[2px] after:h-[2px] after:origin-right after:scale-x-0 after:rounded-sm after:bg-current after:transition-transform after:content-[''] " +
  "hover:after:origin-left hover:after:scale-x-100 focus-visible:after:origin-left focus-visible:after:scale-x-100 focus-visible:outline-none";

/**
 * The logged-out top bar, drawn like the landing page's header: opaque, one hairline, the same height,
 * brand, link styles and buttons (the landing's own CSS is not loaded here, so its values are repeated).
 */
function GuestBar() {
  const t = useTranslations("landing.nav");

  return (
    <header className="sticky top-0 z-50 border-b border-[#ededed]/[0.11] bg-[#111113] pt-[env(safe-area-inset-top)] text-[#ededed]">
      <div className="mx-auto flex h-14 w-[min(100%_-_3rem,1280px)] items-center gap-16 sm:h-[72px] sm:w-[min(100%_-_6rem,1280px)] lg:w-[min(100%_-_10rem,1280px)]">
        <NextLink href="/" className="inline-flex flex-none items-center text-[20px] leading-none font-medium tracking-[-0.02em] sm:text-[22px]">
          Ani<span className="text-[#de6161]">Sync</span>
        </NextLink>

        <nav aria-label={t("label")} className="hidden h-full min-w-0 flex-1 items-center gap-1 lg:flex">
          {guestLinks.map(({ href, key, menu }) => (
            <NextLink key={key} href={href} className={guestLinkClass}>
              {t(key)}
              {menu && <ChevronDown size={12} className="opacity-60" aria-hidden="true" />}
            </NextLink>
          ))}
        </nav>

        <div className="ml-auto flex flex-none items-center gap-4">
          <LanguageSwitch />
          <NextLink href="/login" className={`${guestLinkClass} px-2`}>
            {t("login")}
          </NextLink>
          <NextLink
            href="/signup"
            className="inline-flex h-11 flex-none items-center justify-center whitespace-nowrap rounded-lg bg-[#de6161] px-6 text-[15px] font-medium text-[#111113] transition-colors hover:bg-[color-mix(in_oklab,#de6161_86%,#ededed)]"
          >
            {t("primary")}
          </NextLink>
        </div>
      </div>
    </header>
  );
}

export default function NavClient({
  isLoggedIn,
  displayName,
  className = "",
}: {
  links?: NavLinkItem[];
  isLoggedIn: boolean;
  displayName: string;
  className?: string;
}) {
  const t = useTranslations("nav");
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  if (!isLoggedIn) return <GuestBar />;

  return (
    <Navbar maxWidth="lg" position="sticky" isBordered isBlurred className={`pt-[env(safe-area-inset-top)] ${className}`}>
      <NavbarBrand>
        <NextLink href="/dashboard" className="font-semibold tracking-tight text-foreground">
          Ani<span className="text-primary">Sync</span>
        </NextLink>
      </NavbarBrand>

      <NavbarContent justify="end" className="items-center gap-1 sm:gap-2">
        <NavbarItem>
          <LanguageSwitch />
        </NavbarItem>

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
      </NavbarContent>
    </Navbar>
  );
}
