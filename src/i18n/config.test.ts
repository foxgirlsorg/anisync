import { test } from "node:test";
import assert from "node:assert/strict";
import { matchAcceptLanguage, pickFallbackLocale } from "@/i18n/config";

const base = { acceptLanguage: "ru-RU,ru;q=0.9", autoDetect: true, defaultLocale: "en" as const };

test("pickFallbackLocale: saved user locale wins over Accept-Language and admin default", () => {
  assert.equal(pickFallbackLocale({ ...base, userLocale: "en", defaultLocale: "ru" }), "en");
});

test("pickFallbackLocale: unsupported stored locale is ignored", () => {
  assert.equal(pickFallbackLocale({ ...base, userLocale: "de" }), "ru");
  assert.equal(pickFallbackLocale({ ...base, userLocale: null, acceptLanguage: null, defaultLocale: "ru" }), "ru");
});

test("pickFallbackLocale: Accept-Language is skipped when auto-detect is off", () => {
  assert.equal(pickFallbackLocale({ ...base, userLocale: null, autoDetect: false, defaultLocale: "en" }), "en");
});

test("pickFallbackLocale: no signals falls back to the admin default", () => {
  assert.equal(pickFallbackLocale({ userLocale: undefined, acceptLanguage: "de-DE", autoDetect: true, defaultLocale: "ru" }), "ru");
});

test("matchAcceptLanguage: honours q-values and region tags", () => {
  assert.equal(matchAcceptLanguage("fr;q=0.9, ru-RU;q=0.8, en;q=0.5"), "ru");
  assert.equal(matchAcceptLanguage("ru;q=0, en;q=0.5"), "en");
  assert.equal(matchAcceptLanguage(null), null);
});
