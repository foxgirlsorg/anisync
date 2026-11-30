import { test } from "node:test";
import assert from "node:assert/strict";
import { resetEmailName, resolveResetEmailLocale } from "@/lib/forgotPassword";

test("reset email language: saved user locale, then admin default, then en", () => {
  assert.equal(resolveResetEmailLocale("ru", "en"), "ru");
  assert.equal(resolveResetEmailLocale(null, "ru"), "ru");
  assert.equal(resolveResetEmailLocale(undefined, null), "en");
});

test("unsupported stored locales are skipped", () => {
  assert.equal(resolveResetEmailLocale("de", "ru"), "ru");
  assert.equal(resolveResetEmailLocale("fr", "de"), "en");
});

test("greeting name prefers the display name and falls back to the email", () => {
  assert.equal(resetEmailName("  Mika ", "mika@example.com"), "Mika");
  assert.equal(resetEmailName("   ", "mika@example.com"), "mika@example.com");
  assert.equal(resetEmailName(null, "mika@example.com"), "mika@example.com");
});
