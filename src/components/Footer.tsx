import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

export default async function Footer({ withTabs = false }: { withTabs?: boolean }) {
  const t = await getTranslations("footer");
  const link = "rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <footer
      className={`mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-divider px-4 pt-5 text-xs text-default-500 ${
        withTabs ? "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-5" : "pb-5"
      }`}
    >
      <span className="w-full md:w-auto">© {new Date().getFullYear()} AniSync</span>
      <nav aria-label={t("label")}>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li>
            <NextLink href="/about" className={link}>
              {t("about")}
            </NextLink>
          </li>
          <li>
            <NextLink href="/terms" className={link}>
              {t("terms")}
            </NextLink>
          </li>
          <li>
            <NextLink href="/privacy" className={link}>
              {t("privacy")}
            </NextLink>
          </li>
          <li>
            <a href="https://foxgirls.org" target="_blank" rel="noopener noreferrer" className={link}>
              foxgirls.org
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
