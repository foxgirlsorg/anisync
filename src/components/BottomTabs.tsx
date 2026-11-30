"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { isNavActive, navIcons, type NavLinkItem } from "@/components/NavClient";

export default function BottomTabs({ links }: { links: NavLinkItem[] }) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("tabsLabel")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {links.map((l) => {
          const active = isNavActive(pathname, l.href);
          const Icon = navIcons[l.key];
          return (
            <li key={l.href} className="flex min-w-0 flex-1">
              <NextLink
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active ? "text-primary" : "text-default-500 active:text-foreground"
                }`}
              >
                <Icon size={22} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                <span className="w-full truncate text-center text-[11px] leading-tight">
                  {t(`tabs.${l.key}`)}
                </span>
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
