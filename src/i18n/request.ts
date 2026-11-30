import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { getSettings } from "@/lib/settings";
import { SETTINGS_KEYS } from "@/lib/constants";
import { createLogger } from "@/lib/logger";
import {
  defaultLocale,
  isLocale,
  localeCookieName,
  matchAcceptLanguage,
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
  // (a) explicit user choice via cookie
  const cookieValue = (await cookies()).get(localeCookieName)?.value;
  if (isLocale(cookieValue)) return cookieValue;

  const settings = await readLocaleSettings();

  // (b) browser preference, if admin enabled auto-detection
  if (settings.autoDetect) {
    const detected = matchAcceptLanguage((await headers()).get("accept-language"));
    if (detected) return detected;
  }

  // (c) admin-configured default, (d) "en"
  return settings.defaultLocale;
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return { locale, messages };
});
