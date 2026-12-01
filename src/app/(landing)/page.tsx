import { getLocale, getTranslations } from "next-intl/server";
import { Check, CircleCheck, Clock, History, LayoutDashboard, Pencil, Plus, RefreshCw, SkipForward } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { SERVICE_LABELS, type ServiceId } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";
import LandingLangSwitch from "@/components/LandingLangSwitch";
import { localeLabels } from "@/i18n/config";

export const dynamic = "force-dynamic";

function ArrowIcon() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" />
      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

// The dashboard's service cards (src/components/DashboardClient.tsx). Usernames are placeholders.
const HERO_SERVICES: { service: ServiceId; user: string; source?: boolean }[] = [
  { service: "MAL", user: "sakura_chan", source: true },
  { service: "ANILIST", user: "sakura" },
  { service: "SHIKIMORI", user: "sakura_chan" },
  { service: "ANILIBERTY", user: "sakura-ani" },
];

// The sync queue rows (the sync page): title, MAL id and progress, status, score.
const QUEUE_ROWS = [
  { av: "FR", tone: "1", title: "Frieren", detail: "MAL #52991 · Ep 28/28", status: "done" as const, score: "9/10" },
  { av: "DM", tone: "3", title: "Dungeon Meshi", detail: "MAL #52701 · Ep 24/24", status: "open" as const, score: "9/10" },
  { av: "AD", tone: "4", title: "Apothecary Diaries", detail: "MAL #54492 · Ep 24/24", status: "open" as const, score: "8/10" },
  { av: "VS", tone: "2", title: "Vinland Saga S2", detail: "MAL #49387 · Ep 24/24", status: "open" as const, score: "9/10" },
  { av: "VG", tone: "5", title: "Vagabond (Manga)", detail: "MAL #656 · Ch 327", status: "you" as const, score: "10/10" },
  { av: "FM", tone: "1", title: "FMA: Brotherhood", detail: "MAL #5114 · Ep 64/64", status: "done" as const, score: "10/10" },
  { av: "SG", tone: "3", title: "Steins;Gate", detail: "MAL #9253 · Ep 24/24", status: "done" as const, score: "9/10" },
];

export default async function LandingPage() {
  const [locale, t, tNav, tDash, tHist, tCommon, user] = await Promise.all([
    getLocale(),
    getTranslations("landing"),
    getTranslations("nav"),
    getTranslations("dashboard"),
    getTranslations("history"),
    getTranslations("common"),
    getCurrentUser().catch(() => null),
  ]);

  const currentLocale = (locale === "ru" ? "ru" : "en") as Locale;
  const isSignedIn = user !== null;
  const primaryHref = isSignedIn ? "/dashboard" : "/signup";
  const primaryLabel = isSignedIn ? t("nav.primarySignedIn") : t("nav.primary");

  // The latest run card (the history page's RunStats layout) with a sample of 318 entries.
  const heroStats = [
    { key: "created", value: 1, Icon: Plus, warn: false },
    { key: "updated", value: 6, Icon: Pencil, warn: false },
    { key: "unchanged", value: 310, Icon: Check, warn: false },
    { key: "skipped", value: 1, Icon: SkipForward, warn: true },
  ] as const;

  const lanesSpec = JSON.stringify({
    layout: "lanes",
    curve: "curve",
    ground: "none",
    alt: t("features.diagramAlt"),
    input: {
      label: t("features.diagramInput"),
      icon: "si:myanimelist",
      sub: t("features.diagramInputSub"),
    },
    core: {
      label: t("features.diagramCore"),
      icon: "ui:key",
    },
    lanes: [
      {
        label: "AniList",
        icon: "si:anilist",
        sub: t("features.diagramLane1Sub"),
        done: true,
      },
      {
        label: "Shikimori",
        icon: "si:shikimori",
        sub: t("features.diagramLane2Sub"),
        done: true,
      },
      {
        label: "AniLiberty",
        icon: "si:aniliberty",
        sub: t("features.diagramLane3Sub"),
        done: true,
      },
    ],
  });

  return (
    <>
      <header className="nav">
        <div className="wrap nav__bar">
          <a className="skip-link" href="#top">
            {t("skip")}
          </a>
          <a className="nav__logo" href="#top">
            <span>
              Ani<span className="brand-accent">Sync</span>
            </span>
          </a>
          <nav className="nav__links" aria-label={t("nav.label")}>
            <div className="nav__item">
              <a className="nav__link" href="#app">
                {t("nav.features")}{" "}
                <svg className="chev" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M3 4.5l3 3 3-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </a>
              <div className="nav__menu">
                <div className="wrap grid">
                  <div className="menu-col span-3">
                    <p className="t-label">{t("nav.mega.syncGroup")}</p>
                    <a href="#app">
                      {t("nav.mega.syncFlow")}
                      <span>{t("nav.mega.syncFlowDesc")}</span>
                    </a>
                    <a href="#features">
                      {t("nav.mega.fieldToggles")}
                      <span>{t("nav.mega.fieldTogglesDesc")}</span>
                    </a>
                    <a href="#features">
                      {t("nav.mega.skipLog")}
                      <span>{t("nav.mega.skipLogDesc")}</span>
                    </a>
                  </div>
                  <div className="menu-col span-3">
                    <p className="t-label">{t("nav.mega.hostGroup")}</p>
                    <a href="#architecture">
                      {t("nav.mega.docker")}
                      <span>{t("nav.mega.dockerDesc")}</span>
                    </a>
                    <a href="#architecture">
                      {t("nav.mega.adminUi")}
                      <span>{t("nav.mega.adminUiDesc")}</span>
                    </a>
                    <a href="#faq">
                      {t("nav.mega.faq")}
                      <span>{t("nav.mega.faqDesc")}</span>
                    </a>
                  </div>
                  <a className="menu-card span-3 start-10" href="#features">
                    <div className="panel" aria-hidden="true">
                      <div className="menu-code">
                        <span className="menu-code__top">
                          <span>AniLiberty</span>
                          <span>aniliberty.top</span>
                        </span>
                        <span className="menu-code__val">842-916</span>
                        <span className="menu-code__sub">{t("nav.mega.cardCode")}</span>
                      </div>
                    </div>
                    <span className="t-card">{t("nav.mega.cardTitle")}</span>
                    <span className="t-small muted">{t("nav.mega.cardSub")}</span>
                  </a>
                </div>
              </div>
            </div>
            <div className="nav__item">
              <a className="nav__link" href="#features">
                {t("nav.rules")}
              </a>
            </div>
            <div className="nav__item">
              <a className="nav__link" href="#faq">
                {t("nav.questions")}
              </a>
            </div>
            <div className="nav__item">
              <a className="nav__link" href="#architecture">
                {t("nav.hosting")}
              </a>
            </div>
          </nav>

          <div className="nav__actions">
            <LandingLangSwitch current={currentLocale} items={[{ locale: "en", label: localeLabels.en }, { locale: "ru", label: localeLabels.ru }]} ariaLabel={tCommon("language")} />
            {!isSignedIn && (
              <a className="nav__link" href="/login">
                {t("nav.login")}
              </a>
            )}
            <a className="btn btn--primary" href={primaryHref}>
              {primaryLabel}
            </a>
          </div>

          <button className="nav__toggle" type="button" aria-expanded="false" aria-label={t("nav.menuButton")}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>

      <main id="top">
        {/* Screen 1: Hero (dealt: collage, effect: gradient-mesh) */}
        <section className="hero hero--collage" data-enter="" aria-labelledby="hero-h">
          <div className="wrap">
            <div className="hero-text grid hero__grid">
              <div className="hero__text span-5">
                <h1 id="hero-h">{t("hero.h1")}</h1>
                <p className="hero__lead">{t("hero.lead")}</p>
                <div className="btn-row">
                  <a className="btn btn--primary" href={primaryHref}>
                    {primaryLabel}
                    <ArrowIcon />
                  </a>
                  <a className="btn btn--secondary" href="#app">
                    {t("hero.secondary")}
                  </a>
                </div>
              </div>

              <div
                className="hero__art span-6 start-7" data-ui-pause-host=""
                role="img"
                aria-label={t("hero.artLabel")}
                data-fx="gradient-mesh"
                data-fx-seed="4463ff01"
                data-fx-palette='{"bg":"#cdd6c6","surface":"#dce3d6","ink":"#262d24","accent":"#6c8e63"}'
                data-fx-params='{"speed":0.25}'
              >
              <div className="ly-piece ly-piece--main d-win" aria-hidden="true">
                <div className="d-nav">
                  <span className="d-nav__brand">
                    Ani<span>Sync</span>
                  </span>
                  <span className="d-nav__links">
                    <span className="d-nav__link is-on">
                      <LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tNav("tabs.dashboard")}
                    </span>
                    <span className="d-nav__link">
                      <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tNav("tabs.sync")}
                    </span>
                    <span className="d-nav__link">
                      <History size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tNav("tabs.history")}
                    </span>
                  </span>
                  <span className="d-nav__avatar">A</span>
                </div>
                <div className="d-page">
                  <h4 className="d-page__head">{tDash("services.title")}</h4>
                  <div className="d-svcs">
                    {HERO_SERVICES.map((svc) => (
                      <div className="d-svc" key={svc.service}>
                        <div className="d-svc__head">
                          <span className="d-svc__tile">
                            <ProviderIcon service={svc.service} size={20} />
                          </span>
                          <span className="d-svc__name">{SERVICE_LABELS[svc.service]}</span>
                          {svc.source && <span className="a-chip a-chip--pri">{tDash("services.source")}</span>}
                        </div>
                        <span className="a-chip a-chip--ok a-dot d-svc__chip">
                          {tDash("services.connectedAs", { username: svc.user })}
                        </span>
                        <span className="a-btn a-btn--dan d-svc__btn">{tDash("services.disconnect")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ly-piece ly-piece--note d-card" aria-hidden="true" data-ly-steps="700">
                <div className="d-card__row" data-step="">
                  <h5>{t("hero.noteTitle")}</h5>
                  <time className="d-card__time">18:00</time>
                </div>
                <div className="d-card__chips" data-step="">
                  <span className="a-chip a-chip--ok">
                    <CircleCheck size={14} strokeWidth={1.75} aria-hidden="true" />
                    {tHist("status.success")}
                  </span>
                  <span className="a-chip a-chip--line">
                    <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
                    {tHist("trigger.scheduled")}
                  </span>
                </div>
                <div className="d-stats" data-step="">
                  {heroStats.map(({ key, value, Icon, warn }) => (
                    <div className={warn ? "d-stat d-stat--warn" : "d-stat"} key={key}>
                      <span className="d-stat__label">
                        <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                        {tHist(`stats.${key}`)}
                      </span>
                      <span className="d-stat__value">{value}</span>
                    </div>
                  ))}
                </div>
                <div className="d-reason" data-step="">
                  <span>{t("hero.noteLine3Prefix")}</span>
                  <span>{t("hero.noteLine3Text")}</span>
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* Screen 2: App frame (dealt ground: bg-halo) */}
        <section className="section bg-halo" id="app" aria-labelledby="app-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5">
                <h2 id="app-h">{t("app.h2")}</h2>
              </div>
              <div className="span-6 start-7 stack-4">
                <p className="t-lead muted">{t("app.lead")}</p>
                <a className="link" href="#features">
                  {t("app.link")}
                  <ArrowIcon />
                </a>
              </div>
            </div>

            <div className="ui app fill" role="img" aria-label={t("app.frameLabel")} data-ui-pause-host="">
              <div className="app__pane app__pane--list" aria-hidden="true">
                <div
                  className="ui ui-panel ui-win"
                  data-ui="window"
                  data-open={t("app.winOpen")}
                  data-work={t("app.winWork")}
                  data-done={t("app.winDone")}
                >
                  <div className="ui-win__bar">
                    <span className="ui-win__title">{t("app.winCrumbLeaf")}</span>
                    <span className="ui-spacer" />
                    <span className="a-btn a-btn--pri">
                      <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                      {tDash("sync.run")}
                    </span>
                  </div>
                  <div className="ui-win__main">
                    <div className="ui-win__cols" aria-hidden="true">
                      <span className="ui-win__colAv" />
                      <span className="ui-win__colTitle">{t("app.colTitle")}</span>
                      <span className="ui-win__colSt">{t("app.colStatus")}</span>
                      <span className="ui-win__colScore">{t("app.colScore")}</span>
                    </div>
                    <ul className="ui-win__rows">
                      {QUEUE_ROWS.map((row) => (
                        <li className="ui-win__row" data-row="" key={row.title}>
                          <span className="ui-avatar" data-tone={row.tone}>
                            {row.av}
                          </span>
                          <span className="ui-win__txt">
                            <span className="ui-win__who">{row.title}</span>
                            <span className="ui-win__sub">{row.detail}</span>
                          </span>
                          <span
                            className={
                              row.status === "done"
                                ? "ui-win__st is-done"
                                : row.status === "you"
                                  ? "ui-win__st is-you"
                                  : "ui-win__st"
                            }
                            data-st=""
                          >
                            {row.status === "done"
                              ? t("app.winDone")
                              : row.status === "you"
                                ? t("hero.statusSkipped")
                                : t("app.winOpen")}
                          </span>
                          <span className="ui-win__age">{row.score}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="app__pane app__pane--open" data-ui-loop="" aria-hidden="true">
                <div className="ui ui-panel ui-pipe" data-ui="pipeline-board">
                  <div className="ui-pipe__head">
                    <svg className="ui-icon ui-pipe__branch" viewBox="0 0 16 16" aria-hidden="true">
                      <circle cx="4.5" cy="3.5" r="1.5" />
                      <circle cx="4.5" cy="12.5" r="1.5" />
                      <circle cx="11.5" cy="5" r="1.5" />
                      <path d="M4.5 5v6M11.5 6.5c0 2.6-2.2 3.6-5.6 4.6" />
                    </svg>
                    <span className="ui-pipe__repo">{t("app.pipeRepo")}</span>
                    <i className="ui-pipe__slash">/</i>
                    <code className="ui-pipe__ref">{t("app.pipeRef")}</code>
                    <span className="ui-pipe__run">{t("app.pipeRun")}</span>
                    <span className="ui-spacer" />
                    <span className="ui-pipe__total">
                      <svg className="ui-icon" viewBox="0 0 16 16" aria-hidden="true">
                        <circle cx="8" cy="8.5" r="5.5" />
                        <path d="M8 5.5v3l2 1.25M6.5 1.75h3" />
                      </svg>
                      <span data-pipe-total="">{t("app.pipeTotal")}</span>
                    </span>
                    <span
                      className="ui-chip ui-chip--ink ui-chip--live ui-pipe__chip"
                      data-pipe-chip=""
                      data-done={t("app.pipeDone")}
                    >
                      {t("app.pipeRunning")}
                    </span>
                  </div>
                  <div className="ui-pipe__commit">
                    <span className="ui-avatar" data-tone="4">
                      AS
                    </span>
                    <span className="ui-pipe__msg">{t("app.pipeMsg")}</span>
                    <code className="ui-pipe__sha">mal-id</code>
                    <button
                      className="ui-btn ui-btn--ghost ui-btn--sm ui-pipe__btn"
                      type="button"
                      tabIndex={-1}
                      data-pipe-btn=""
                      data-done={t("app.pipeBtnDone")}
                    >
                      {t("app.pipeBtn")}
                    </button>
                  </div>
                  <ol className="ui-pipe__steps">
                    <li className="ui-pipe__step is-done" data-step="read">
                      <span className="ui-pipe__ico">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4.5 8.2 2.3 2.3 4.7-5" />
                        </svg>
                      </span>
                      <span className="ui-pipe__name">
                        <span className="ui-pipe__tool" aria-hidden="true">
                          <ProviderIcon service="MAL" size={14} />
                        </span>
                        <span className="ui-pipe__nm">{t("app.stepRead")}</span>
                      </span>
                      <code className="ui-pipe__cmd">{t("app.stepReadCmd")}</code>
                      <span className="ui-pipe__time" data-time="">
                        2s
                      </span>
                      <span className="ui-pipe__bar">
                        <i />
                      </span>
                    </li>
                    <li className="ui-pipe__step is-run" data-step="anilist" style={{ "--k": 0.65 } as React.CSSProperties}>
                      <span className="ui-pipe__ico">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4.5 8.2 2.3 2.3 4.7-5" />
                        </svg>
                      </span>
                      <span className="ui-pipe__name">
                        <span className="ui-pipe__tool" aria-hidden="true">
                          <ProviderIcon service="ANILIST" size={14} />
                        </span>
                        <span className="ui-pipe__nm">{t("app.stepAnilist")}</span>
                      </span>
                      <code className="ui-pipe__cmd">{t("app.stepAnilistCmd")}</code>
                      <span className="ui-pipe__time" data-time="6s">
                        4s
                      </span>
                      <span className="ui-pipe__bar">
                        <i />
                      </span>
                    </li>
                    <li className="ui-pipe__step" data-step="shikimori">
                      <span className="ui-pipe__ico">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4.5 8.2 2.3 2.3 4.7-5" />
                        </svg>
                      </span>
                      <span className="ui-pipe__name">
                        <span className="ui-pipe__tool" aria-hidden="true">
                          <ProviderIcon service="SHIKIMORI" size={14} />
                        </span>
                        <span className="ui-pipe__nm">{t("app.stepShikimori")}</span>
                      </span>
                      <code className="ui-pipe__cmd">{t("app.stepShikimoriCmd")}</code>
                      <span className="ui-pipe__time" data-time="5s">
                        {t("app.queued")}
                      </span>
                      <span className="ui-pipe__bar">
                        <i />
                      </span>
                    </li>
                    <li className="ui-pipe__step" data-step="aniliberty">
                      <span className="ui-pipe__ico">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4.5 8.2 2.3 2.3 4.7-5" />
                        </svg>
                      </span>
                      <span className="ui-pipe__name">
                        <span className="ui-pipe__tool" aria-hidden="true">
                          <ProviderIcon service="ANILIBERTY" size={14} />
                        </span>
                        <span className="ui-pipe__nm">{t("app.stepAniliberty")}</span>
                      </span>
                      <code className="ui-pipe__cmd">{t("app.stepAnilibertyCmd")}</code>
                      <span className="ui-pipe__time" data-time="4s">
                        {t("app.queued")}
                      </span>
                      <span className="ui-pipe__bar">
                        <i />
                      </span>
                    </li>
                  </ol>
                  <div className="ui-pipe__log" aria-hidden="true">
                    <span className="ui-pipe__line" data-step="read">
                      <b>$</b> GET /v2/users/@me/animelist?fields=list_status
                    </span>
                    <span className="ui-pipe__line" data-step="read">
                      264 anime + 54 manga entries fetched (MyAnimeList)
                    </span>
                    <span className="ui-pipe__line is-on" data-step="anilist">
                      <b>$</b> POST https://graphql.anilist.co SaveMediaListEntry
                    </span>
                    <span className="ui-pipe__line is-on" data-step="anilist">
                      MAL #52701 Dungeon Meshi -&gt; ep 24/24, score 9
                    </span>
                    <span className="ui-pipe__line is-on" data-step="anilist">
                      AniList done: 1 created, 4 updated, 313 unchanged
                    </span>
                    <span className="ui-pipe__line" data-step="shikimori">
                      <b>$</b> POST https://shikimori.one/api/graphql userRate
                    </span>
                    <span className="ui-pipe__line" data-step="shikimori">
                      Shikimori done: 0 created, 2 updated, 0 skipped
                    </span>
                    <span className="ui-pipe__line" data-step="aniliberty">
                      <b>$</b> PUT /api/v1/accounts/users/me/collections
                    </span>
                    <span className="ui-pipe__line" data-step="aniliberty">
                      AniLiberty done: anime status &amp; scores synced, 1 manga skipped
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Screens 3-4: Features 2x2 (.g2, 2 screens; dealt card ground: painterly-landscape) */}
        <section className="section g2" id="features" style={{ "--hm": 2 } as React.CSSProperties} aria-labelledby="features-h">
          <div className="wrap">
            <div className="group">
              <div className="section-head">
                <h2 id="features-h">{t("features.h2")}</h2>
              </div>
              <div className="grid">
                <article className="card card--row m-nolift span-6">
                  <h3>{t("features.card1Title")}</h3>
                  <p>{t("features.card1Body")}</p>
                  <div
                    className="panel panel--flush"
                    data-fx="painterly-landscape"
                    data-fx-seed="21"
                    data-fx-palette='{"bg":"#a3b0b6","accent":"#c49a6c"}'
                    data-fx-params='{"blur":1,"brush":0.35,"slope":0,"hillY":0.3,"horizon":0.62,"drift":0}'
                    role="img"
                    aria-label={t("features.card1Title")}
                  >
                    <div className="stage stage--fade-b" aria-hidden="true">
                      <div
                        className="at-right to-edge"
                        style={{ "--ax": "28px", "--ay": "32px", "--ay-sm": "16px" } as React.CSSProperties}
                        data-ui-loop=""
                      >
                        <div className="ui ui-panel ui-toggles" data-ui="toggles">
                          <div className="ui-head">
                            <svg className="ui-icon ui-toggles__ico" viewBox="0 0 16 16" aria-hidden="true">
                              <path d="M8 1.8 13 4v3.6c0 3-2.1 5.4-5 6.6-2.9-1.2-5-3.6-5-6.6V4z" />
                              <path d="m5.8 8 1.6 1.6 3-3.2" />
                            </svg>
                            <div className="ui-title">{t("features.togglesHead")}</div>
                            <span className="ui-spacer" />
                            <div className="ui-meta" data-tg-count="">
                              {t("features.togglesCount")}
                            </div>
                          </div>
                          <ul className="ui-toggles__list">
                            <li className="ui-tg">
                              <span className="ui-tg__text">
                                <span className="ui-tg__label">{t("features.t1Label")}</span>
                                <span className="ui-tg__sub">{t("features.t1Sub")}</span>
                              </span>
                              <span className="ui-switch is-on" aria-hidden="true">
                                <i />
                              </span>
                            </li>
                            <li className="ui-tg">
                              <span className="ui-tg__text">
                                <span className="ui-tg__label">{t("features.t2Label")}</span>
                                <span className="ui-tg__sub">{t("features.t2Sub")}</span>
                              </span>
                              <span className="ui-switch is-on" aria-hidden="true">
                                <i />
                              </span>
                            </li>
                            <li className="ui-tg">
                              <span className="ui-tg__text">
                                <span className="ui-tg__label">{t("features.t3Label")}</span>
                                <span className="ui-tg__sub">{t("features.t3Sub")}</span>
                              </span>
                              <span className="ui-switch" aria-hidden="true">
                                <i />
                              </span>
                            </li>
                            <li className="ui-tg">
                              <span className="ui-tg__text">
                                <span className="ui-tg__label">{t("features.t4Label")}</span>
                                <span className="ui-tg__sub">{t("features.t4Sub")}</span>
                              </span>
                              <span className="ui-switch is-on" aria-hidden="true">
                                <i />
                              </span>
                            </li>
                            <li className="ui-tg">
                              <span className="ui-tg__text">
                                <span className="ui-tg__label">{t("features.t5Label")}</span>
                                <span className="ui-tg__sub">{t("features.t5Sub")}</span>
                              </span>
                              <span className="ui-switch is-on" aria-hidden="true">
                                <i />
                              </span>
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>

                <article className="card card--row m-nolift span-6">
                  <h3>{t("features.card2Title")}</h3>
                  <p>{t("features.card2Body")}</p>
                  <div className="panel panel--flush" role="img" aria-label={t("features.card2Title")}>
                    <div className="stage stage--fade-b" aria-hidden="true">
                      <div
                        className="at-rise fit"
                        style={
                          {
                            "--fit-max": "400px",
                            "--ax": "max(24px, 50% - 200px)",
                            "--ay": "36px",
                            "--ay-sm": "16px",
                          } as React.CSSProperties
                        }
                      >
                        <div className="ui ui-notify" data-ui="notify">
                          <ul className="ui-notify__list" data-notify-list="">
                            <li className="ui-note">
                              <span className="ui-agent ui-note__av" aria-hidden="true" />
                              <span className="ui-note__text">
                                <span className="ui-note__title">
                                  {t("features.n1Title")}
                                  <time>{t("features.n1Time")}</time>
                                </span>
                                <span className="ui-note__body">{t("features.n1Body")}</span>
                              </span>
                              <span className="ui-btn ui-btn--sm ui-note__btn">{t("features.n1Btn")}</span>
                            </li>
                            <li className="ui-note">
                              <span className="ui-avatar ui-note__av" data-tone="2">
                                AL
                              </span>
                              <span className="ui-note__text">
                                <span className="ui-note__title">
                                  {t("features.n2Title")}
                                  <time>{t("features.n2Time")}</time>
                                </span>
                                <span className="ui-note__body">{t("features.n2Body")}</span>
                              </span>
                            </li>
                            <li className="ui-note">
                              <span className="ui-note__ico">
                                <svg className="ui-icon" viewBox="0 0 16 16">
                                  <path d="m3.5 8.4 2.8 2.8 6.2-6.4" />
                                </svg>
                              </span>
                              <span className="ui-note__text">
                                <span className="ui-note__title">
                                  {t("features.n3Title")}
                                  <time>{t("features.n3Time")}</time>
                                </span>
                                <span className="ui-note__body">{t("features.n3Body")}</span>
                              </span>
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              </div>
            </div>

            <div className="grid">
              <article className="card card--row m-nolift span-6">
                <h3>{t("features.card3Title")}</h3>
                <p>{t("features.card3Body")}</p>
                <div className="panel panel--flush panel--dg">
                  <div className="dg" data-diagram="" data-icon-base="/assets/icons/">
                    <script type="application/json" dangerouslySetInnerHTML={{ __html: lanesSpec }} />
                  </div>
                </div>
              </article>

              <article className="card card--row m-nolift span-6">
                <h3>{t("features.card4Title")}</h3>
                <p>{t("features.card4Body")}</p>
                <div className="panel panel--flush" role="img" aria-label={t("features.card4Title")}>
                  <div className="stage stage--fade-b" aria-hidden="true">
                    <div
                      className="at-rise fit"
                      style={
                        {
                          "--fit-max": "396px",
                          "--ax": "max(24px, 50% - 198px)",
                          "--ay": "36px",
                          "--ay-sm": "16px",
                        } as React.CSSProperties
                      }
                    >
                      <div className="ui ui-panel ui-apps" data-ui="integrations">
                        <div className="ui-head">
                          <div className="ui-title">{t("features.appsHead")}</div>
                          <span className="ui-spacer" />
                          <div className="ui-meta" data-apps-count="">
                            {t("features.appsCount")}
                          </div>
                        </div>
                        <ul className="ui-apps__list">
                          <li className="ui-app is-on">
                            <span className="ui-logo ui-logo--sm">
                              <ProviderIcon service="MAL" size={20} />
                            </span>
                            <span className="ui-app__text">
                              <span className="ui-app__name">MyAnimeList</span>
                              <span className="ui-app__sub">{t("features.appMalSub")}</span>
                            </span>
                            <span className="ui-app__state">
                              <span className="ui-chip ui-app__on">{t("features.appConnected")}</span>
                              <span className="ui-btn ui-btn--ghost ui-btn--sm ui-app__connect">
                                <span className="ui-spin ui-app__spin" aria-hidden="true" />
                                <span>{t("features.appConnect")}</span>
                              </span>
                            </span>
                          </li>
                          <li className="ui-app is-on">
                            <span className="ui-logo ui-logo--sm">
                              <ProviderIcon service="ANILIST" size={20} />
                            </span>
                            <span className="ui-app__text">
                              <span className="ui-app__name">AniList</span>
                              <span className="ui-app__sub">{t("features.appAnilistSub")}</span>
                            </span>
                            <span className="ui-app__state">
                              <span className="ui-chip ui-app__on">{t("features.appConnected")}</span>
                              <span className="ui-btn ui-btn--ghost ui-btn--sm ui-app__connect">
                                <span className="ui-spin ui-app__spin" aria-hidden="true" />
                                <span>{t("features.appConnect")}</span>
                              </span>
                            </span>
                          </li>
                          <li className="ui-app" data-apps-target="">
                            <span className="ui-logo ui-logo--sm">
                              <ProviderIcon service="SHIKIMORI" size={20} />
                            </span>
                            <span className="ui-app__text">
                              <span className="ui-app__name">Shikimori</span>
                              <span className="ui-app__sub">{t("features.appShikiSub")}</span>
                            </span>
                            <span className="ui-app__state">
                              <span className="ui-chip ui-app__on">{t("features.appConnected")}</span>
                              <span className="ui-btn ui-btn--ghost ui-btn--sm ui-app__connect">
                                <span className="ui-spin ui-app__spin" aria-hidden="true" />
                                <span>{t("features.appConnect")}</span>
                              </span>
                            </span>
                          </li>
                          <li className="ui-app is-on">
                            <span className="ui-logo ui-logo--sm">
                              <ProviderIcon service="ANILIBERTY" size={20} />
                            </span>
                            <span className="ui-app__text">
                              <span className="ui-app__name">AniLiberty</span>
                              <span className="ui-app__sub">{t("features.appLibertySub")}</span>
                            </span>
                            <span className="ui-app__state">
                              <span className="ui-chip ui-app__on">{t("features.appConnected")}</span>
                              <span className="ui-btn ui-btn--ghost ui-btn--sm ui-app__connect">
                                <span className="ui-spin ui-app__spin" aria-hidden="true" />
                                <span>{t("features.appConnect")}</span>
                              </span>
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Screen 6: FAQ (open answers, no accordion) */}
        <section className="section" id="faq" style={{ "--hm": 2 } as React.CSSProperties} aria-labelledby="faq-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-4">
                <h2 id="faq-h">{t("faq.h2")}</h2>
                <p className="t-lead muted">{t("faq.lead")}</p>
                <a className="link" href="https://github.com/foxgirlsorg/anisync/issues" target="_blank" rel="noopener noreferrer">
                  {t("faq.link")}
                  <ArrowIcon />
                </a>
                <div className="faq-card" aria-label={t("faq.cardTitle")}>
                  <p className="t-label muted">{t("faq.cardTitle")}</p>
                  <div className="faq-services">
                    <div className="faq-service">
                      <span className="ic-tile">
                        <img className="ic ic-24 ic-wide" src="/assets/icons/myanimelist.svg" alt="" width={24} height={12} loading="lazy" />
                      </span>
                      <span className="faq-service__text">
                        <span className="faq-service__name">MyAnimeList</span>
                        <span className="faq-service__sub">{t("faq.authMal")}</span>
                      </span>
                    </div>
                    <div className="faq-service">
                      <span className="ic-tile">
                        <img className="ic ic-24 ic-land" src="/assets/icons/anilist.svg" alt="" width={22} height={17} loading="lazy" />
                      </span>
                      <span className="faq-service__text">
                        <span className="faq-service__name">AniList</span>
                        <span className="faq-service__sub">{t("faq.authAnilist")}</span>
                      </span>
                    </div>
                    <div className="faq-service">
                      <span className="ic-tile">
                        <img className="ic ic-24" src="/assets/icons/shikimori.svg" alt="" width={20} height={20} loading="lazy" />
                      </span>
                      <span className="faq-service__text">
                        <span className="faq-service__name">Shikimori</span>
                        <span className="faq-service__sub">{t("faq.authShiki")}</span>
                      </span>
                    </div>
                    <div className="faq-service">
                      <span className="ic-tile">
                        <img className="ic ic-24" src="/assets/icons/aniliberty.svg" alt="" width={22} height={22} loading="lazy" />
                      </span>
                      <span className="faq-service__text">
                        <span className="faq-service__name">AniLiberty</span>
                        <span className="faq-service__sub">{t("faq.authLiberty")}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="span-6 start-7 faq">
                <div className="faq__item">
                  <h3>{t("faq.q1")}</h3>
                  <p>{t("faq.a1")}</p>
                </div>
                <div className="faq__item">
                  <h3>{t("faq.q2")}</h3>
                  <p>{t("faq.a2")}</p>
                </div>
                <div className="faq__item">
                  <h3>{t("faq.q3")}</h3>
                  <p>{t("faq.a3")}</p>
                </div>
                <div className="faq__item">
                  <h3>{t("faq.q4")}</h3>
                  <p>{t("faq.a4")}</p>
                </div>
                <div className="faq__item">
                  <h3>{t("faq.q5")}</h3>
                  <p>{t("faq.a5")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* Screen 5: Architecture & Self-hosting + Dealt Moment (counter-rolls) */}
        <section className="section" id="architecture" style={{ "--hm": 2 } as React.CSSProperties} aria-labelledby="arch-h">
          <div className="wrap">
            <div className="grid">
              <div className="span-5 stack-5">
                <h2 id="arch-h">{t("architecture.h2")}</h2>
                <p className="t-lead muted">{t("architecture.lead")}</p>
                <ul className="rows">
                  <li>
                    <span className="rows__name">{t("architecture.row1Name")}</span>
                    <span className="rows__value">{t("architecture.row1Val")}</span>
                  </li>
                  <li>
                    <span className="rows__name">{t("architecture.row2Name")}</span>
                    <span className="rows__value">{t("architecture.row2Val")}</span>
                  </li>
                  <li>
                    <span className="rows__name">{t("architecture.row3Name")}</span>
                    <span className="rows__value">{t("architecture.row3Val")}</span>
                  </li>
                  <li>
                    <span className="rows__name">{t("architecture.row4Name")}</span>
                    <span className="rows__value">{t("architecture.row4Val")}</span>
                  </li>
                </ul>
                <a className="link" href="https://github.com/foxgirlsorg/anisync" target="_blank" rel="noopener noreferrer">
                  {t("architecture.link")}
                  <ArrowIcon />
                </a>
              </div>

              <div className="span-6 start-7">
                <div className="arch-stats" data-moment="counter-rolls">
                  <div className="arch-stat">
                    <p className="t-stat">{t("architecture.stat1Val")}</p>
                    <p className="t-small muted">{t("architecture.stat1Label")}</p>
                  </div>
                  <div className="arch-stat">
                    <p className="t-stat">{t("architecture.stat2Val")}</p>
                    <p className="t-small muted">{t("architecture.stat2Label")}</p>
                  </div>
                  <div className="arch-stat">
                    <p className="t-stat">{t("architecture.stat3Val")}</p>
                    <p className="t-small muted">{t("architecture.stat3Label")}</p>
                  </div>
                  <div className="arch-stat">
                    <p className="t-stat">{t("architecture.stat4Val")}</p>
                    <p className="t-small muted">{t("architecture.stat4Label")}</p>
                  </div>
                </div>

                <div className="arch-stack">
                  <p className="t-label muted">{t("architecture.stackLabel")}</p>
                  <div className="arch-stack__row">
                    <div className="arch-tile">
                      <span className="ic-tile">
                        <img className="ic ic-28 ic-land" src="/assets/icons/docker.svg" alt="" width={28} height={20} loading="lazy" />
                      </span>
                      <span className="arch-tile__name">Docker</span>
                    </div>
                    <div className="arch-tile">
                      <span className="ic-tile">
                        <img className="ic ic-28 ic-wide" src="/assets/icons/sqlite.svg" alt="" width={28} height={13} loading="lazy" />
                      </span>
                      <span className="arch-tile__name">SQLite</span>
                    </div>
                    <div className="arch-tile">
                      <span className="ic-tile">
                        <img className="ic ic-28 ic-land" src="/assets/icons/mariadb.svg" alt="" width={28} height={19} loading="lazy" />
                      </span>
                      <span className="arch-tile__name">MariaDB</span>
                    </div>
                    <div className="arch-tile">
                      <span className="ic-tile">
                        <img className="ic ic-28 ic-ink" src="/assets/icons/github.svg" alt="" width={28} height={27} loading="lazy" />
                      </span>
                      <span className="arch-tile__name">GitHub</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* Screen 7: Closing CTA (close-word) + Footer (footer-columns) */}
      <footer className="footer closing" id="contact" style={{ "--hm": 2 } as React.CSSProperties} aria-labelledby="close-h">
        <div className="wrap">
          <div className="closing__cta close--word">
            <div className="section-head--split">
              <div>
                <h2 id="close-h">{t("footer.closeH2")}</h2>
                <p className="t-lead">{t("footer.closeLead")}</p>
              </div>
              <a className="btn btn--primary" href={primaryHref}>
                {primaryLabel}
                <ArrowIcon />
              </a>
            </div>
            <p className="close__word" aria-hidden="true">
              AniSync
            </p>
          </div>

          <div className="closing__links">
            <div className="grid">
              <div className="span-4 stack-4">
                <a className="nav__logo" href="#top">
                  <span>
                    Ani<span className="brand-accent">Sync</span>
                  </span>
                </a>
                <p className="footer__lede">{t("footer.lede")}</p>
              </div>
              <div className="span-2 footer__col">
                <h3>{t("footer.colProduct")}</h3>
                <ul>
                  <li>
                    <a href="#app">{t("footer.linkOverview")}</a>
                  </li>
                  <li>
                    <a href="#features">{t("footer.linkRules")}</a>
                  </li>
                  <li>
                    <a href="#architecture">{t("footer.linkHosting")}</a>
                  </li>
                  <li>
                    <a href="#faq">{t("footer.linkFaq")}</a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>{t("footer.colServices")}</h3>
                <ul>
                  <li>
                    <a href="https://myanimelist.net" target="_blank" rel="noopener noreferrer">
                      MyAnimeList
                    </a>
                  </li>
                  <li>
                    <a href="https://anilist.co" target="_blank" rel="noopener noreferrer">
                      AniList
                    </a>
                  </li>
                  <li>
                    <a href="https://shikimori.one" target="_blank" rel="noopener noreferrer">
                      Shikimori
                    </a>
                  </li>
                  <li>
                    <a href="https://aniliberty.top" target="_blank" rel="noopener noreferrer">
                      AniLiberty
                    </a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>{t("footer.colAccount")}</h3>
                <ul>
                  <li>
                    <a href="/signup">{t("footer.linkSignin")}</a>
                  </li>
                  <li>
                    <a href="/login">{t("footer.linkLogin")}</a>
                  </li>
                  <li>
                    <a href="/about">{t("footer.linkAbout")}</a>
                  </li>
                  <li>
                    <a href="/terms">{t("footer.terms")}</a>
                  </li>
                  <li>
                    <a href="/privacy">{t("footer.privacy")}</a>
                  </li>
                </ul>
              </div>
              <div className="span-2 footer__col">
                <h3>{t("footer.colProject")}</h3>
                <ul>
                  <li>
                    <a href="https://github.com/foxgirlsorg/anisync" target="_blank" rel="noopener noreferrer">
                      {t("footer.linkGithub")}
                    </a>
                  </li>
                  <li>
                    <a href="https://github.com/foxgirlsorg/anisync/issues" target="_blank" rel="noopener noreferrer">
                      {t("footer.linkIssues")}
                    </a>
                  </li>
                  <li>
                    <a href="https://github.com/foxgirlsorg/anisync/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">
                      {t("footer.linkLicense")}
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="footer__legal">
              <span>{t("footer.legal", { year: new Date().getFullYear() })}</span>
              <span className="footer__credit">
                {t("footer.madeBy")}{" "}
                <a href="https://foxgirls.org" target="_blank" rel="noopener noreferrer">
                  <img className="footer__credit-logo" src="/foxgirls.svg" alt="" aria-hidden="true" />
                  foxgirls.org
                </a>
              </span>
              <span className="credits">{t("footer.credits")}</span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
