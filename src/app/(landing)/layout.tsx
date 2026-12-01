import type { Metadata, Viewport } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { appUrl } from "@/lib/settings";
import LandingKitLoader from "@/components/LandingKitLoader";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  const title = t("title");
  const description = t("description");

  return {
    metadataBase: new URL(appUrl()),
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      images: [{ url: "/share.jpg" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/share.jpg"],
    },
    icons: {
      icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    },
    other: {
      "site-kind": "software",
      "page-type": "software",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111113",
};

const paletteAndPageCss = `
:root {
  --p-bg: #111113; --p-surface: #19191d; --p-ink: #ededed; --p-muted: #888889;
  --p-accent: #de6161; --p-accent-ink: #111113; --p-action: #de6161; --p-action-ink: #111113;
  --p-inv-bg: #ededed; --p-inv-surface: #dbdbdb; --p-inv-ink: #111113; --p-inv-muted: #5b5b5c;
  --p-inv-accent: #111113; --p-inv-accent-ink: #ededed; --p-inv-action: #111113; --p-inv-action-ink: #ededed;
  --font-display: "Geist", system-ui, sans-serif;
  --font-text: "Geist", system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --display-weight: 500;
  --display-tracking: -0.035em;
  --display-tracking-xl: -0.045em;
}
.brand-accent { color: var(--action); }
.lang { position: relative; }
.lang__btn {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 0; border-radius: 8px;
  background: transparent; color: inherit; font: 500 14px/1 var(--font-text); cursor: pointer;
  transition: background-color 160ms ease;
}
.lang__btn:hover, .lang__btn[aria-expanded="true"] { background: rgb(255 255 255 / .08); }
.lang__btn:disabled { opacity: 0.6; cursor: wait; }
.lang__menu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 60; min-width: 160px; margin: 0; padding: 4px; list-style: none;
  background: #1e1e1e; border: 1px solid #333; border-radius: 12px; box-shadow: 0 16px 40px -12px rgb(0 0 0 / .8);
}
.lang__item {
  display: block; width: 100%; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent; color: #ededed;
  font: 400 14px/1.2 var(--font-text); text-align: left; cursor: pointer;
}
.lang__item:hover { background: #2a2a2a; }
.lang__item.is-on { background: rgb(222 97 97 / .16); color: #f39a9a; }

/* Hero art: the dashboard window and its latest-run card. Both are the app's own UI in its HeroUI dark
   theme (src/hero.ts): background #161616, card #1e1e1e, default-100 #262626, divider #333, primary
   #de6161, success #4caf6a, warning #f5a524, danger #e05252, radius 12 (large) / 8 (medium) / 6 (small). */
.hero__art {
  background:
    radial-gradient(70% 60% at 18% 12%, color-mix(in oklab, var(--ground-surface) 80%, white), transparent 70%),
    radial-gradient(60% 50% at 90% 100%, color-mix(in oklab, var(--ground-bg) 80%, var(--ground-accent)), transparent 70%),
    var(--ground-bg);
}
.hero__art { container-type: inline-size; }
/* The kit's entrance eases the hero art from scale .98 to 1; the art is never scaled, so it keeps its size from the first frame. */
html body .hero__art { scale: none !important; }
/* Whatever the width, the window's contents shrink or truncate instead of spilling out of their cards. */
.d-win, .d-page, .d-svcs, .d-svc, .d-svc__head { min-width: 0; }
.d-svc { overflow: hidden; }
.d-svc .a-chip, .d-svc__chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@container (max-width: 520px) { .hero__art .d-svcs { grid-template-columns: minmax(0, 1fr); } .hero__art .d-svc:nth-child(n + 3) { display: none; } .hero__art .d-svc__btn { display: none; } }
.hero__proof { font-size: var(--t-small); color: #c4c4c8; }

/* The app palette, set on the sections that show it. The kit's --fx-* values follow it, so every
   fragment (cards, chips, switches) takes the app's colours. */
.hero__art, #app, #features {
  --a-bg: #161616; --a-card: #1e1e1e; --a-c2: #262626; --a-div: #333333;
  --a-fg: #ededed; --a-mut: #999999; --a-pri: #de6161; --a-pri-fg: #161616;
  --a-ok: #4caf6a; --a-ok-t: #6fcf8b; --a-warn-t: #f7c061; --a-dan-t: #ef7b7b;
  --fx-bg: var(--a-card); --fx-surface: var(--a-c2); --fx-ink: var(--a-fg); --fx-muted: var(--a-mut);
  --fx-accent: var(--a-pri); --fx-accent-ink: var(--a-pri-fg);
  --ui-radius: 12px;
}

/* HeroUI primitives: Chip sm (24px pill, 12px text), Button sm 32px / md 40px (radius 6) */
.a-chip {
  display: inline-flex; align-items: center; gap: 6px; flex: none; max-width: 100%;
  height: 24px; padding: 0 8px; border-radius: 999px;
  font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap;
  background: var(--a-c2); color: var(--a-fg);
}
.a-chip svg { width: 14px; height: 14px; flex: none; }
.a-chip--ok { background: rgb(76 175 106 / .15); color: var(--a-ok-t); }
.a-chip--pri { background: rgb(222 97 97 / .15); color: #f2a3a3; }
.a-chip--warn { background: rgb(245 165 36 / .15); color: var(--a-warn-t); }
.a-chip--line { background: transparent; box-shadow: inset 0 0 0 1px var(--a-div); }
.a-dot::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
.a-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: none;
  height: 32px; padding: 0 12px; border-radius: 6px;
  font-size: 14px; font-weight: 500; line-height: 1; white-space: nowrap;
  background: var(--a-c2); color: var(--a-fg);
}
.a-btn svg { width: 16px; height: 16px; flex: none; }
.a-btn--pri { background: var(--a-pri); color: var(--a-pri-fg); }
.a-btn--dan { background: rgb(224 82 82 / .15); color: var(--a-dan-t); }

/* Hero window: the dashboard (navbar, accounts) */
.d-win {
  background: var(--a-bg); color: var(--a-fg); border-radius: 12px; overflow: hidden;
  border: 1px solid var(--a-div);
  font: 400 14px/1.4 var(--font-text); text-align: left;
  box-shadow: 0 28px 64px -26px rgb(0 0 0 / .72);
}
.d-nav {
  display: flex; align-items: center; gap: 28px; height: 56px; padding: 0 20px;
  border-bottom: 1px solid var(--a-div); background: var(--a-bg);
}
.d-nav__brand { font: 600 16px/1 var(--font-text); letter-spacing: -0.02em; color: var(--a-fg); white-space: nowrap; }
.d-nav__brand span { color: var(--a-pri); }
.d-nav__links { display: flex; align-items: stretch; gap: 20px; height: 56px; font-size: 14px; }
.d-nav__link {
  position: relative; display: inline-flex; align-items: center; gap: 6px;
  color: var(--a-mut); white-space: nowrap;
}
.d-nav__link svg { width: 16px; height: 16px; flex: none; }
.d-nav__link.is-on { color: var(--a-fg); font-weight: 500; }
.d-nav__link.is-on::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; border-radius: 2px; background: var(--a-pri);
}
.d-nav__avatar {
  margin-left: auto; flex: none; width: 32px; height: 32px; border-radius: 50%;
  display: grid; place-items: center; background: #3a3a3a; color: var(--a-fg); font-size: 14px; font-weight: 500;
}
.d-page { display: grid; align-content: start; gap: 16px; padding: 20px; }
.d-page__head { margin: 0; font: 500 14px/1.2 var(--font-text); color: var(--a-mut); }
.d-svcs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.d-svc {
  display: grid; align-content: start; gap: 12px; min-width: 0;
  padding: 16px; border-radius: 12px; background: var(--a-card); border: 1px solid var(--a-div);
}
.d-svc__head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.d-svc__tile {
  flex: none; width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center;
  background: var(--a-c2); color: var(--a-fg);
}
.d-svc__name { flex: 0 0 auto; min-width: 0; font: 500 15px/1.2 var(--font-text); color: var(--a-fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.d-svc__head .a-chip { margin-left: auto; }
.d-svc__btn { width: 100%; height: 40px; }

/* Latest-run card (the history page's run card: chips, figures in tiles, skip reasons) */
.d-card {
  display: grid; gap: 10px; padding: 14px; border-radius: 12px;
  background: var(--a-card); color: var(--a-fg); border: 1px solid var(--a-div);
  font: 400 14px/1.4 var(--font-text); text-align: left;
  box-shadow: 0 18px 44px -18px rgb(0 0 0 / .8);
}
.d-card__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; }
.d-card h5 { margin: 0; min-width: 0; font: 500 16px/1.2 var(--font-text); color: var(--a-fg); }
.d-card__time { flex: none; font-size: 12px; color: var(--a-mut); }
.d-card__chips { display: flex; flex-wrap: wrap; gap: 8px; }
.d-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.d-stat {
  display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 8px;
  background: var(--a-c2); color: var(--a-mut);
}
.d-stat__label { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.d-stat__value { font-size: 22px; font-weight: 600; line-height: 1.2; color: var(--a-fg); font-variant-numeric: tabular-nums; }
.d-stat--warn { background: rgb(245 165 36 / .15); color: var(--a-warn-t); }
.d-stat--warn .d-stat__value { color: var(--a-warn-t); }
.d-reason {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 12px; border-radius: 8px; background: var(--a-c2); font-size: 14px; color: var(--a-fg);
}
.d-reason span:last-child { color: var(--a-mut); text-align: right; }

/* Nav mega card mini preview */
.menu-card .panel { --p-h: 152px; display: grid; place-items: center; padding: 16px; }
.menu-code {
  width: 100%; background: #17191c; color: #eceef0; border-radius: 10px; padding: 12px 14px;
  box-shadow: 0 0 0 1px rgb(255 255 255 / .1); display: grid; gap: 6px;
}
.menu-code__top { display: flex; justify-content: space-between; font-size: 12px; color: #9ea3aa; }
.menu-code__val { font: 500 20px/1.1 var(--font-mono); letter-spacing: 0.1em; color: #f4f5f6; }
.menu-code__sub { font-size: 12px; color: #7ce09b; }

/* App frame: the sync queue beside the sync pipeline, in the app's own cards */
#app.bg-halo {
  display: flex; flex-direction: column;
  padding: var(--padt) 0 calc(var(--padb) + var(--bar));
  min-height: calc(var(--h, 1) * 100svh);
}
.app.ui {
  display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 16px; margin-top: var(--s-7);
  padding: 16px; background: var(--a-bg); border: 1px solid var(--a-div); border-radius: 12px;
  box-shadow: 0 28px 64px -26px rgb(0 0 0 / .72);
}
.app > .app__pane { position: relative; min-width: 0; min-height: 0; }
.app > .app__pane > .ui-panel {
  width: 100%; height: 100%; border: 1px solid var(--a-div); border-radius: 12px;
  background: var(--a-card); box-shadow: none;
}
.app > .app__pane::after { display: none; }
.app .ui-win { width: 100%; }
.app .ui-win__bar {
  display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 16px;
  border-bottom: 1px solid var(--a-div); background: none;
}
.app .ui-win__title { font: 500 16px/1.2 var(--font-text); color: var(--a-fg); white-space: nowrap; }
.app .ui-win__main { padding: 0; }
.app .ui-win__cols, .app .ui-win__row {
  display: flex; align-items: center; gap: 12px; padding: 0 16px;
}
.app .ui-win__cols {
  height: 36px; border-bottom: 1px solid var(--a-div);
  font-size: 12px; line-height: 1; color: var(--a-mut);
}
.app .ui-win__colAv { width: 32px; flex: none; }
.app .ui-win__colTitle { flex: 1; min-width: 0; }
.app .ui-win__colSt { width: 84px; flex: none; text-align: center; }
.app .ui-win__colScore { width: 44px; flex: none; text-align: right; }
.app .ui-win__row { height: 52px; font-size: 14px; line-height: 1.2; transition: background-color 260ms var(--u-ease); }
.app .ui-win__row + .ui-win__row { box-shadow: inset 0 1px 0 var(--a-div); }
.app .ui-win__row.is-sel { background: rgb(255 255 255 / .03); }
.app .ui-avatar {
  width: 32px; height: 32px; flex: none; border-radius: 8px; box-shadow: none;
  display: grid; place-items: center; background: var(--a-c2); color: var(--a-fg);
  font: 600 12px/1 var(--font-text);
}
.app .ui-avatar[data-tone] { background: var(--a-c2); color: var(--a-fg); }
.app .ui-win__txt { display: grid; flex: 1; min-width: 0; gap: 2px; }
.app .ui-win__who { font-weight: 500; color: var(--a-fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.app .ui-win__sub { font-size: 12px; color: var(--a-mut); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.app .ui-win__age { display: block; width: 44px; flex: none; text-align: right; font-size: 13px; font-variant-numeric: tabular-nums; color: var(--a-mut); }
.app .ui-win__st {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none;
  width: 84px; height: 24px; padding: 0 8px; border-radius: 999px; box-shadow: none;
  font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap; color: var(--a-mut); background: var(--a-c2);
  transition: color 240ms var(--u-ease), background-color 240ms var(--u-ease);
}
.app .ui-win__st::before { content: none; }
.app .ui-win__st.is-done { background: rgb(76 175 106 / .15); color: var(--a-ok-t); box-shadow: none; }
.app .ui-win__st.is-you { background: rgb(245 165 36 / .15); color: var(--a-warn-t); box-shadow: none; }
.app .ui-win__st.is-work { background: rgb(222 97 97 / .15); color: #f2a3a3; box-shadow: none; }
.app .ui-win__st.is-work::before {
  content: ""; display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%;
  border: 1.5px solid rgb(242 163 163 / .35); border-top-color: currentColor; background: none; opacity: 1;
  animation: ui-spin 800ms linear infinite;
}
/* narrow panes keep the same row: the score stays, the status chip stays */
.app .ui-win__age { display: block; }
@container ui-win (max-width: 539px) {
  .app .ui-win__cols { display: flex; }
  .app .ui-win__colSt { width: 84px; }
}

/* sync pipeline: the run card (run, commit, steps) */
.app .ui-pipe { width: 100%; height: 100%; display: flex; flex-direction: column; }
.app .ui-pipe__log { flex: 1 1 auto; }
.app .ui-pipe__head {
  display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 16px;
  border-bottom: 1px solid var(--a-div);
}
.app .ui-pipe__repo, .app .ui-pipe__run { font-size: 13px; color: var(--a-mut); }
.app .ui-pipe__ref {
  padding: 0 6px; height: 22px; display: inline-flex; align-items: center; border-radius: 6px;
  font: 500 12px/1 var(--font-mono); color: var(--a-fg); background: var(--a-c2); box-shadow: none;
}
.app .ui-pipe__total { font: 500 12px/1 var(--font-mono); color: var(--a-fg); }
.app .ui-pipe__total .ui-icon { color: var(--a-mut); }
.app .ui-pipe__chip {
  height: 24px; padding: 0 8px; border-radius: 999px; background: rgb(222 97 97 / .15); color: #f2a3a3;
  font-size: 12px; font-weight: 500; line-height: 1; box-shadow: none;
}
.app .ui-pipe__chip::before { width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: 1; }
.app .ui-pipe.is-passed .ui-pipe__chip { background: rgb(76 175 106 / .15); color: var(--a-ok-t); box-shadow: none; }
.app .ui-pipe__commit {
  display: flex; align-items: center; gap: 12px; height: 56px; padding: 0 16px;
  border-bottom: 1px solid var(--a-div); background: var(--a-bg);
}
.app .ui-pipe__msg { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; color: var(--a-fg); }
.app .ui-pipe__sha { font: 12px/1 var(--font-mono); color: var(--a-mut); }
.app .ui-pipe__btn {
  height: 32px; padding: 0 12px; border-radius: 6px; font-size: 14px; font-weight: 500; line-height: 1;
  background: var(--a-c2); color: var(--a-fg); box-shadow: none;
}
.app .ui-pipe__steps { padding: 8px 0; }
.app .ui-pipe__step { height: 48px; padding: 0 16px 0 16px; column-gap: 12px; }
.app .ui-pipe__step.is-run { background: rgb(255 255 255 / .03); }
.app .ui-pipe__name { font-size: 14px; font-weight: 500; color: var(--a-mut); }
.app .ui-pipe__step:is(.is-done, .is-run) .ui-pipe__name { color: var(--a-fg); }
.app .ui-pipe__cmd { font: 12px/1.2 var(--font-mono); color: var(--a-mut); }
.app .ui-pipe__time { font: 12px/1 var(--font-mono); color: var(--a-mut); }
.app .ui-pipe__tool {
  width: 24px; height: 24px; border-radius: 6px; background: var(--a-c2); box-shadow: none; color: var(--a-fg);
}
.app .ui-pipe__tool svg { width: 14px; height: 14px; }
.app .ui-pipe__step.is-done .ui-pipe__ico { color: var(--a-ok-t); }
.app .ui-pipe__step.is-done .ui-pipe__ico::after { box-shadow: inset 0 0 0 1.5px rgb(111 207 139 / .7); }
.app .ui-pipe__bar { left: 56px; right: 16px; }
.app .ui-pipe .ui-pipe__steps { gap: 12px; padding: 12px; }
.app .ui-pipe .ui-pipe__step { padding: 10px; column-gap: 8px; }
.app .ui-pipe .ui-pipe__name { gap: 6px; font-size: 13px; }
.app .ui-pipe .ui-pipe__tool { width: 22px; height: 22px; }

/* Features: the same app fragments inside their cards (dark card surface, coral primary) */
#features .ui-toggles, #features .ui-apps { background: var(--a-card); border: 1px solid var(--a-div); border-radius: 12px; }
#features .ui-head { height: 44px; }
#features .ui-title { font-size: 14px; font-weight: 500; }
#features .ui-meta { font-size: 12px; color: var(--a-mut); }
#features .ui-toggles__list { padding: 0; }
#features .ui-tg { min-height: 50px; padding: 7px 16px; }
#features .ui-tg + .ui-tg { box-shadow: inset 0 1px 0 var(--a-div); }
#features .ui-tg__label { font-size: 14px; font-weight: 500; }
#features .ui-tg__sub { font-size: 12px; color: var(--a-mut); }
#features .ui-tg.is-active { background: rgb(222 97 97 / .06); }
#features .ui-switch {
  width: 40px; height: 24px; border-radius: 999px; background: #3d3d3d; box-shadow: none;
}
#features .ui-switch i { top: 2px; left: 2px; width: 20px; height: 20px; background: #ededed; box-shadow: 0 1px 2px rgb(0 0 0 / .35); }
#features .ui-switch.is-on { background: var(--a-pri); }
#features .ui-switch.is-on i { transform: translateX(16px); background: #fff; }
#features .ui-tg.is-active .ui-switch.is-on { background: var(--a-pri); }

#features .ui-notify__list { gap: 12px; }
#features .ui-note {
  height: auto; min-height: 64px; padding: 12px 14px; border-radius: 12px;
  background: var(--a-card); border: 1px solid var(--a-div); box-shadow: 0 6px 16px -10px rgb(0 0 0 / .7);
}
#features .ui-note:first-child { box-shadow: 0 18px 40px -18px rgb(0 0 0 / .8); }
#features .ui-note__av, #features .ui-note__ico {
  width: 32px; height: 32px; border-radius: 8px; background: var(--a-c2); color: var(--a-fg); box-shadow: none;
  font-size: 12px; font-weight: 600;
}
#features .ui-note__ico svg { width: 16px; height: 16px; color: var(--a-ok-t); }
#features .ui-note__title { font-size: 14px; font-weight: 500; color: var(--a-fg); }
#features .ui-note__title time { font-size: 12px; font-weight: 400; color: var(--a-mut); }
#features .ui-note__body { font-size: 13px; color: var(--a-mut); white-space: normal; line-height: 18px; }
#features .ui-note .ui-btn {
  height: 32px; padding: 0 12px; border-radius: 6px; font-size: 14px; font-weight: 500;
  background: var(--a-c2); color: var(--a-fg); box-shadow: none;
}

#features .ui-apps__list { padding: 0; }
#features .ui-app { height: 52px; padding: 0 16px; }
#features .ui-app + .ui-app { box-shadow: inset 0 1px 0 var(--a-div); }
#features .ui-app__name { font-size: 14px; font-weight: 500; }
#features .ui-app__sub { font-size: 12px; color: var(--a-mut); }
#features .ui-logo {
  display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 8px;
  background: var(--a-c2); color: var(--a-fg); box-shadow: none;
}
#features .ui-logo svg { width: 18px; height: 18px; }
#features .ui-app .ui-app__on {
  height: 24px; padding: 0 8px; border-radius: 999px; background: rgb(76 175 106 / .15); color: var(--a-ok-t);
  font-size: 12px; font-weight: 500; line-height: 24px; box-shadow: none;
}
#features .ui-app .ui-app__on::before { content: none; }
#features .ui-app .ui-app__connect {
  height: 32px; padding: 0 12px; border-radius: 6px; font-size: 14px; font-weight: 500;
  background: var(--a-pri); color: var(--a-pri-fg); box-shadow: none;
}
#features .ui-app .ui-app__spin { border-color: rgb(22 22 22 / .4); border-top-color: var(--a-pri-fg); }

/* ID-matching diagram: its nodes and lines in the app's colours */
#features .panel--dg .dg {
  --dg-ink: var(--a-fg); --dg-muted: var(--a-mut); --dg-accent: var(--a-pri); --dg-accent-ink: var(--a-pri-fg);
  --dg-pulse: var(--a-pri); --dg-node: var(--a-card); --dg-border: var(--a-div);
  --dg-line: rgb(255 255 255 / .2); --dg-faint: rgb(255 255 255 / .09); --dg-dot: rgb(255 255 255 / .14);
  --dg-r: 12px;
  --dg-shadow: 0 1px 2px rgb(0 0 0 / .4), 0 8px 18px -12px rgb(0 0 0 / .8);
}
#features .panel--dg .dg-node--core { background: var(--a-pri); color: var(--a-pri-fg); box-shadow: none; }
#features .panel--dg .dg-node--core .dg-ic { color: var(--a-pri-fg); }

/* Architecture counter-rolls & stack grid */
.arch-stats { display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--gutter); row-gap: var(--s-6); align-content: start; }
.arch-stat { border-top: 1px solid var(--line); padding-top: var(--s-4); display: grid; gap: var(--s-2); }
.arch-stack { margin-top: var(--s-7); border-top: 1px solid var(--line); padding-top: var(--s-5); display: grid; gap: var(--s-4); }
.arch-stack__row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--gutter); }
.arch-tile {
  display: flex; flex-direction: column; align-items: flex-start; gap: var(--s-3);
  padding: var(--s-4); border-radius: var(--r-md); background: var(--surface); border: 1px solid var(--line);
}
.arch-tile__name { font-size: var(--t-small); font-weight: 500; color: var(--ink); }

/* FAQ service auth visual */
.faq-card {
  margin-top: var(--s-4); padding: var(--s-5); border-radius: var(--r-md);
  background: var(--surface); border: 1px solid var(--line); display: grid; gap: var(--s-4);
}
.faq-services { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-3); }
.faq-service {
  display: flex; align-items: center; gap: var(--s-3); padding: var(--s-3);
  border-radius: var(--r-sm); background: var(--bg); border: 1px solid var(--line); min-width: 0;
}
.faq-service__text { display: grid; gap: 2px; min-width: 0; }
.faq-service__name { font-size: var(--t-small); font-weight: 500; color: var(--ink); line-height: 1.25; }
.faq-service__sub { font-size: 12px; color: #a6a6ab; line-height: 1.25; }

/* Give close-word descender room without clipping */
.close__word { line-height: 1.05; overflow: visible; }

@media (min-width: 1024px) and (max-width: 1279px) {
  .app.ui { grid-template-columns: minmax(0, 4fr) minmax(0, 8fr); }
}
/* Feature card previews: one fixed height so the cards in a row match and nothing is stretched or cut mid-content. */
html body #features .panel { --p-h: 410px; height: auto; min-height: var(--p-h); flex: 1 0 auto; }
html body #features article.card { display: flex; flex-direction: column; }
/* The panel bleeds past the card's foot, so its visible area ends --c-pad above its box: size the content to
   the visible part and centre it there. */
html body #features .panel > .stage, html body #features .panel > .dg { inset: 0 0 calc(var(--c-pad, 28px) + 1px) 0; }
html body #features .stage { -webkit-mask: none; mask: none; }
html body #features .stage > * { top: 50%; bottom: auto; translate: 0 -50%; height: auto; }
html body #features .stage > * > :is([data-ui], .ui) { height: auto; }
@media (min-width: 1024px) { html body #features article.card > p { min-height: 3lh; } }
/* No pause buttons in the feature cards (the kit's disc, and the diagram's). The animations keep playing. The title's
   44px reserve for the kit's disc goes too, so the card titles lay out the same at every width. */
#features button.ui-pause, #features button.loop-pause { display: none; }
#features .ui-pause-beside { padding-right: 0; }
/* Sections take the height of their content (the kit's one-screen-per-section rhythm left cards stretched and sections of unequal height). */
html body main > section.section:not(.hero, .section--hero), html body footer.closing {
  height: auto; min-height: 0; display: block;
  padding-block: clamp(72px, 9vw, 128px);
}
/* The footer ends right under its legal row: the section's desktop bottom pad left an empty band below it. */
html body footer.closing { padding-bottom: clamp(24px, 3vw, 40px); }
/* Legal row: copyright and the foxgirls.org credit at the start, the trademark line after them on wide screens
   (it wraps to its own line below 640px). */
html body .footer__legal { justify-content: flex-start; align-items: center; }
html body .footer__legal .credits { flex-basis: auto; }
@media (min-width: 640px) { html body .footer__legal .credits { margin-left: auto; } }
.footer__credit { display: inline-flex; align-items: center; gap: 6px; }
.footer__credit a { display: inline-flex; align-items: center; gap: 6px; color: inherit; text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 3px; }
html body main > section.section:not(.hero, .section--hero) > .wrap, html body footer.closing > .wrap { height: auto; flex: none; }
html body main > section.section.g2 > .wrap { display: block; }
html body main > section.section.g2 > .wrap > .group + .grid,
html body main > section.section.g2 > .wrap > .group + .group { margin-top: var(--s-6, 48px); }
html body main > section.section.g2 > .wrap > .group { display: block; }
html body main > section.section.g2 .grid:last-child { align-self: auto; flex: none; }
html body main > section.section.g2 > .wrap > .group > .grid + .grid { margin-top: var(--s-4, 24px); }
#app.bg-halo { min-height: 0; }
/* The intro words sit centred against the hero picture, and the closing button centres against its text. */
@media (min-width: 1024px) {
  html body .hero--collage .hero__text { align-self: center; }
  html body .hero--collage .hero__grid { align-items: center; }
}
html body .hero__art { width: 100%; }
html body .closing .section-head--split { align-items: center; }
/* Hero art: the window and the run card stack in normal flow (the card overlaps the window's foot by a fixed
   amount), so nothing is positioned over or cut by anything else at any width. */
html body .hero__art {
  display: flex; flex-direction: column; align-items: stretch; gap: 0;
  height: auto; min-height: 0; flex: none; padding: 24px 24px 68px; margin-top: 0;
}
html body .hero__art > .ly-piece { position: relative; left: auto; top: auto; right: auto; bottom: auto; }
html body .hero__art > .ly-piece--main { width: 100%; max-width: none; z-index: 1; }
html body .hero__art > .ly-piece--note { width: min(340px, 100%); align-self: flex-end; margin: -52px 40px 0 0; z-index: 2; }
html body .hero__art .d-page { padding-bottom: 68px; }
html body .hero__art .d-svc__btn { display: none; }
@container (max-width: 520px) { .hero__art .d-nav { gap: 12px; padding: 0 12px; } .hero__art .d-nav__links { gap: 12px; } .hero__art .d-nav__link svg { display: none; } }
@media (max-width: 639px) { html body .hero__art { padding: 16px; } html body .hero__art .d-page { padding-bottom: 14px; } }
/* The hero takes the height of its content instead of a whole screen. */
html body main > .hero { height: auto; min-height: 0; padding-bottom: clamp(48px, 6vw, 96px); }
html body main > .hero > .wrap { height: auto; display: block; }
html body main > .hero .hero-text { height: auto; }
html body main > #app > .wrap > .app.fill { flex: none; min-height: 0; height: auto; }
html body #app .app > .app__pane > .ui-panel { height: auto; min-height: 520px; }
@media (max-width: 1023px) {
  html body #app .app > .app__pane > .ui-panel { min-height: 0; }
  .app.ui { grid-template-columns: minmax(0, 1fr); }
  .app > .app__pane--list { max-height: 252px; overflow: hidden; }
  .app > .app__pane--list::after {
    content: ""; display: block; position: absolute; inset: auto 0 0 0; height: 64px;
    background: linear-gradient(transparent, var(--a-bg)); pointer-events: none;
  }
  #features .panel { --p-h: 340px; }
}
@media (max-width: 639px) {
  html body .hero__art > .ly-piece--note { display: none; }
  .d-nav { gap: 14px; padding: 0 14px; }
  .d-nav__link:not(.is-on) { display: none; }
  .d-page { gap: 12px; padding: 14px; }
  .d-svcs { gap: 10px; }
  .d-svc { gap: 10px; padding: 12px; }
  .d-svc__head { flex-wrap: wrap; }
  .d-svc__name { font-size: 14px; }
  .d-svc__btn { display: none; }
  .d-svc__tile, .d-svc__head .a-chip { display: none; }
  .d-svc:nth-child(n + 3) { display: none; }
  .d-svc__chip { height: auto; padding: 4px 8px; line-height: 1.25; white-space: normal; }
  .app.ui { min-height: 0; }
  .app > .app__pane--list { display: none; }
  .app .ui-win__colSt, .app .ui-win__colScore { display: none; }
  .app .ui-win__colAv { display: none; }
  #features .panel { --p-h: 320px; }
  #features .stage { --fade-h: 40px; }
  .arch-stack__row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`;

export default async function LandingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      data-type="software"
      data-radius="soft"
      data-ground="sage"
      data-buttons="solid"
      data-motion=""
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..500&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/assets/system.css" />
        <link rel="stylesheet" href="/assets/ui/cards.css" />
        <link rel="stylesheet" href="/assets/motion/motion.css" />
        <link rel="stylesheet" href="/assets/backgrounds/backgrounds.css" />
        <link rel="stylesheet" href="/assets/layout/layout.css" />
        <link rel="stylesheet" href="/assets/icons/icon.css" />
        <link rel="stylesheet" href="/assets/ui/base.css" />
        <link rel="stylesheet" href="/assets/ui/window/fragment.css" />
        <link rel="stylesheet" href="/assets/ui/pipeline-board/fragment.css" />
        <link rel="stylesheet" href="/assets/ui/toggles/fragment.css" />
        <link rel="stylesheet" href="/assets/ui/notify/fragment.css" />
        <link rel="stylesheet" href="/assets/ui/integrations/fragment.css" />
        <link rel="stylesheet" href="/assets/diagrams/diagram.css" />
        <link rel="stylesheet" href="/assets/moments/counter-rolls/moment.css" />
        <style dangerouslySetInnerHTML={{ __html: paletteAndPageCss }} />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700);",
          }}
        />
        <script src="/assets/backgrounds/backgrounds.js" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500);",
          }}
        />
        <link rel="modulepreload" href="/assets/moments/moments.js" />
        <link rel="modulepreload" href="/assets/moments/lib.js" />
        <link rel="modulepreload" href="/assets/moments/counter-rolls/moment.js" />
      </head>
      <body suppressHydrationWarning>
        {children}
        <LandingKitLoader />
      </body>
    </html>
  );
}
