"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";

/** The same language control as the app navbar: a languages icon, the current language, and a menu of both. */
export default function LandingLangSwitch({
  current,
  items,
  ariaLabel,
}: {
  current: Locale;
  items: { locale: Locale; label: string }[];
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function change(next: Locale) {
    setOpen(false);
    if (next === current || pending) return;
    setPending(true);
    try {
      const res = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      });
      if (res.ok) window.location.reload();
      else setPending(false);
    } catch {
      setPending(false);
    }
  }

  const currentLabel = items.find((i) => i.locale === current)?.label ?? current;

  return (
    <div className="lang" ref={root}>
      <button
        type="button"
        className="lang__btn"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 8 6 6" />
          <path d="m4 14 6-6 2-3" />
          <path d="M2 5h12" />
          <path d="M7 2h1" />
          <path d="m22 22-5-10-5 10" />
          <path d="M14 18h6" />
        </svg>
        <span>{currentLabel}</span>
      </button>
      {open && (
        <ul className="lang__menu" role="menu" aria-label={ariaLabel}>
          {items.map((i) => (
            <li key={i.locale} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={i.locale === current}
                className={i.locale === current ? "lang__item is-on" : "lang__item"}
                onClick={() => change(i.locale)}
              >
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
