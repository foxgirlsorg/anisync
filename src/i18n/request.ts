import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { getCurrentUserLocale } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { SETTINGS_KEYS } from "@/lib/constants";
import { createLogger } from "@/lib/logger";
import {
  defaultLocale,
  isLocale,
  localeCookieName,
  pickFallbackLocale,
  type Locale,
} from "@/i18n/config";

const log = createLogger("i18n");

async function readLocaleSettings(): Promise<{ defaultLocale: Locale; autoDetect: boolean }> {
  try {
    const s = await getSettings([SETTINGS_KEYS.DEFAULT_LOCALE, SETTINGS_KEYS.AUTO_DETECT_LOCALE]);
    const configured = s[SETTINGS_KEYS.DEFAULT_LOCALE];
    return {
      defaultLocale: isLocale(configured) ? configured : defaultLocale,
      autoDetect: s[SETTINGS_KEYS.AUTO_DETECT_LOCALE] !== "false",
    };
  } catch (err) {
    // A DB hiccup must not break rendering: fall back to the built-in defaults.
    log.error("failed to read locale settings, using defaults", { error: String(err) });
    return { defaultLocale, autoDetect: true };
  }
}

async function resolveLocale(): Promise<Locale> {
  // (a) explicit choice in the cookie; the other sources are not read at all when it is set
  const cookieValue = (await cookies()).get(localeCookieName)?.value;
  if (isLocale(cookieValue)) return cookieValue;

  // (b) the signed-in user's saved locale, (c) browser preference when auto-detect is on,
  // (d) admin default, (e) "en" (built into defaultLocale)
  const [settings, userLocale] = await Promise.all([readLocaleSettings(), readUserLocale()]);
  return pickFallbackLocale({
    userLocale,
    acceptLanguage: (await headers()).get("accept-language"),
    autoDetect: settings.autoDetect,
    defaultLocale: settings.defaultLocale,
  });
}

/** Only touches the database when a session cookie is present (see getCurrentUserLocale). */
async function readUserLocale(): Promise<string | null> {
  try {
    return await getCurrentUserLocale();
  } catch (err) {
    log.error("failed to read user locale, continuing without it", { error: String(err) });
    return null;
  }
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return { locale, messages };
});
