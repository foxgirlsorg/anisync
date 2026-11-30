"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";

export default function LandingLangSwitch({
  nextLocale,
  label,
  ariaLabel,
}: {
  nextLocale: Locale;
  label: string;
  ariaLabel: string;
}) {
  const [pending, setPending] = useState(false);

  async function onSwitch() {
    if (pending) return;
    setPending(true);
    try {
      const res = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: nextLocale }),
      });
      if (res.ok) {
        window.location.reload();
      } else {
        setPending(false);
      }
    } catch {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className="nav__link nav__lang"
      onClick={onSwitch}
      disabled={pending}
      aria-label={ariaLabel}
    >
      {label}
    </button>
  );
}
