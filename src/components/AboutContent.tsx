"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Card, CardBody, Chip, Link } from "@heroui/react";
import { Bug, ExternalLink, FolderGit2, Hash, Layers, Plug, RefreshCw, Scale } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SYNC_SERVICES, SERVICE_LABELS, SyncServiceId } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";

type Props = { version: string };

const SERVICE_SITES: Record<SyncServiceId, string> = {
  MAL: "https://myanimelist.net",
  ANILIST: "https://anilist.co",
  SHIKIMORI: "https://shikimori.one",
  ANILIBERTY: "https://aniliberty.top",
};

const SITE_URL = "https://foxgirls.org";

const STEPS: { key: "connect" | "pick" | "sync"; icon: LucideIcon }[] = [
  { key: "connect", icon: Plug },
  { key: "pick", icon: Layers },
  { key: "sync", icon: RefreshCw },
];

const PROJECT_LINKS: { key: "repo" | "issues" | "license" | "website"; href: string; icon: LucideIcon | null }[] = [
  { key: "repo", href: "https://github.com/foxgirlsorg/anisync", icon: FolderGit2 },
  { key: "issues", href: "https://github.com/foxgirlsorg/anisync/issues", icon: Bug },
  { key: "license", href: "https://github.com/foxgirlsorg/anisync/blob/main/LICENSE", icon: Scale },
  { key: "website", href: SITE_URL, icon: null },
];

// foxgirls.org logo, used instead of a generic icon for the foxgirls.org entries.
const siteLogo = (className: string) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/foxgirls.svg" alt="" aria-hidden className={className} />
);

const cardClass = "border border-divider bg-content1 shadow-none";
const tileClass = "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-700";

export default function AboutContent({ version }: Props) {
  const t = useTranslations("about");

  const externalProps = {
    isExternal: true,
    target: "_blank",
    rel: "noopener noreferrer",
  } as const;

  const linkRow = (key: string, href: string, label: string, icon: ReactNode) => (
    <li key={key}>
      <Link
        {...externalProps}
        href={href}
        color="foreground"
        underline="none"
        className="group flex min-h-14 items-center gap-3 rounded-medium px-4 py-3 transition-colors hover:bg-default-100 focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-700 transition-transform group-hover:scale-105">
          {icon}
        </span>
        <span className="flex-1 truncate font-medium">{label}</span>
        <ExternalLink size={16} strokeWidth={1.75} className="shrink-0 text-default-400" aria-hidden="true" />
        <span className="sr-only">{`, ${t("newTab")}`}</span>
      </Link>
    </li>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <Chip size="sm" variant="flat" className="font-medium">
            {t("versionChip", { version })}
          </Chip>
        </div>
        <p className="text-base leading-relaxed text-default-500">{t("intro")}</p>
        <div className="flex items-start gap-3 rounded-large border border-divider bg-content1 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-default-100 text-default-600">
            <Hash size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-default-500">{t("keyNote")}</p>
        </div>
        <p className="text-sm text-default-400">
          <Link
            {...externalProps}
            href={SITE_URL}
            color="foreground"
            size="sm"
            underline="hover"
            className="inline-flex items-center gap-2"
          >
            {siteLogo("h-5 w-auto")}
            {t("madeBy")}
          </Link>
          <span className="sr-only">{`, ${t("newTab")}`}</span>
        </p>
      </header>

      <section aria-labelledby="how-heading" className="flex flex-col gap-3">
        <h2 id="how-heading" className="text-sm font-medium text-default-500">
          {t("howTitle")}
        </h2>
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {STEPS.map(({ key, icon: Icon }, index) => (
            <li key={key}>
              <Card className={`${cardClass} h-full transition-transform duration-200 hover:-translate-y-0.5`}>
                <CardBody className="flex flex-col gap-4 px-5 py-5">
                  <div className="flex items-center justify-between">
                    <span className={tileClass}>
                      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium text-default-400" aria-hidden="true">
                      {index + 1}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-medium">{t(`steps.${key}.title`)}</h3>
                    <p className="text-sm text-default-500">{t(`steps.${key}.body`)}</p>
                  </div>
                </CardBody>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="services-heading" className="flex flex-col gap-3">
        <h2 id="services-heading" className="text-sm font-medium text-default-500">
          {t("servicesTitle")}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SYNC_SERVICES.map((service) => (
            <li key={service}>
              <Card className={`${cardClass} transition-transform duration-200 hover:-translate-y-0.5`}>
                <CardBody className="flex flex-row items-center gap-3 px-5 py-4">
                  <span aria-hidden="true" className={tileClass}>
                    <ProviderIcon service={service} size={22} />
                  </span>
                  <span className="font-medium">{SERVICE_LABELS[service]}</span>
                  <Chip size="sm" variant="dot" color="success" className="ml-auto">
                    {t("supported")}
                  </Chip>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="links-heading" className="flex flex-col gap-3">
        <h2 id="links-heading" className="text-sm font-medium text-default-500">
          {t("linksTitle")}
        </h2>
        <Card className={cardClass}>
          <CardBody className="gap-4 p-2">
            <div>
              <h3 className="px-4 pt-2 pb-1 text-xs font-medium uppercase tracking-wide text-default-400">
                {t("linksProject")}
              </h3>
              <ul>
                {PROJECT_LINKS.map(({ key, href, icon: Icon }) =>
                  linkRow(
                    key,
                    href,
                    t(`links.${key}`),
                    Icon ? <Icon size={18} strokeWidth={1.75} aria-hidden="true" /> : siteLogo("h-5 w-auto"),
                  ),
                )}
              </ul>
            </div>
            <div className="border-t border-divider pt-2">
              <h3 className="px-4 pt-2 pb-1 text-xs font-medium uppercase tracking-wide text-default-400">
                {t("linksServices")}
              </h3>
              <ul>
                {SYNC_SERVICES.map((service) =>
                  linkRow(
                    service,
                    SERVICE_SITES[service],
                    SERVICE_LABELS[service],
                    <ProviderIcon service={service} size={18} />,
                  ),
                )}
              </ul>
            </div>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}
