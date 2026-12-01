import NextLink from "next/link";
import { getTranslations } from "next-intl/server";

export default async function Footer({ withTabs = false }: { withTabs?: boolean }) {
  const t = await getTranslations("footer");
  const link = "rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <footer
      className={`mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-divider px-4 pt-5 text-xs text-default-500 ${
        withTabs ? "pb-24 md:pb-5" : "pb-5"
      }`}
    >
      <span>© {new Date().getFullYear()} AniSync</span>
      <nav aria-label={t("label")}>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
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
            <a
              href="https://foxgirls.org"
              target="_blank"
              rel="noopener noreferrer"
              className={`${link} inline-flex items-center gap-2`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/foxgirls.svg" alt="" aria-hidden className="h-4 w-auto" />
              foxgirls.org
            </a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
