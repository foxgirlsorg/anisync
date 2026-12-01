export const locales = ["en", "ru"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";
export const localeCookieName = "NEXT_LOCALE";

export const localeLabels: Record<Locale, string> = {
  en: "English",
  ru: "Русский",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** Picks the best supported locale from an Accept-Language header (q-values respected). */
export function matchAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { tag: (tag ?? "").trim().toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (isLocale(base)) return base;
  }
  return null;
}

/**
 * Fallback chain once the explicit cookie is absent or invalid:
 * saved user locale → Accept-Language (only when auto-detect is on) → admin default.
 * A stored value that is no longer a supported locale is ignored.
 */
export function pickFallbackLocale(input: {
  userLocale: unknown;
  acceptLanguage: string | null | undefined;
  autoDetect: boolean;
  defaultLocale: Locale;
}): Locale {
  if (isLocale(input.userLocale)) return input.userLocale;
  if (input.autoDetect) {
    const detected = matchAcceptLanguage(input.acceptLanguage);
    if (detected) return detected;
  }
  return input.defaultLocale;
}
