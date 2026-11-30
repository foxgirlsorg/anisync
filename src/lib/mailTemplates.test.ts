import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, renderPasswordResetEmail, renderTestEmail, resolveEmailLocale } from "@/lib/mailTemplates";

const URL_PLAIN = "https://anisync.example/reset-password?token=abc_-X";
const URL_SPECIAL = 'https://anisync.example/reset-password?token=a%2Bb&x="1"';

test("escapeHtml escapes the five HTML-significant characters", () => {
  assert.equal(escapeHtml(`<a href="x">&'</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  assert.equal(escapeHtml("plain text"), "plain text");
});

test("unknown, empty and missing locales fall back to English", () => {
  assert.equal(resolveEmailLocale("ru"), "ru");
  assert.equal(resolveEmailLocale("en"), "en");
  assert.equal(resolveEmailLocale("de"), "en");
  assert.equal(resolveEmailLocale(""), "en");
  assert.equal(resolveEmailLocale(null), "en");
  assert.equal(resolveEmailLocale(undefined), "en");
});

test("password reset email picks the locale for subject and body", () => {
  const en = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN });
  const ru = renderPasswordResetEmail({ locale: "ru", url: URL_PLAIN });
  assert.match(en.subject, /Reset your AniSync password/);
  assert.match(ru.subject, /Сброс пароля в AniSync/);
  assert.match(en.html, /lang="en"/);
  assert.match(ru.html, /lang="ru"/);
  assert.match(ru.text, /Сбросить пароль/);
  assert.equal(renderPasswordResetEmail({ locale: "de", url: URL_PLAIN }).subject, en.subject);
});

test("password reset email contains the link in both HTML and text", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN });
  assert.ok(mail.html.includes(URL_PLAIN), "html has the raw url (no special characters)");
  assert.ok(mail.text.includes(URL_PLAIN), "text has the url");
  assert.match(mail.html, /<a href="https:\/\/anisync\.example\/reset-password\?token=abc_-X"/);
});

test("url with special characters is escaped in HTML but intact in text", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_SPECIAL });
  const escaped = escapeHtml(URL_SPECIAL);
  assert.ok(mail.html.includes(`href="${escaped}"`), "href is attribute-escaped");
  assert.ok(!mail.html.includes('x="1"'), "raw quotes never reach the html");
  assert.ok(mail.text.includes(URL_SPECIAL));
});

test("name is HTML-escaped and never appears raw in the html", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, name: '<img src=x onerror="alert(1)">' });
  assert.ok(!mail.html.includes("<img"), "no raw tag from the name");
  assert.ok(mail.html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(mail.text.includes('<img src=x onerror="alert(1)">'), "text body stays plain");
});

test("name is used in the greeting, anonymous greeting when missing or blank", () => {
  assert.match(renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, name: "Ada" }).text, /^Hi Ada,/);
  assert.match(renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, name: "   " }).text, /^Hi,/);
  assert.match(renderPasswordResetEmail({ locale: "ru", url: URL_PLAIN }).text, /^Здравствуйте!/);
});

test("app name is escaped and defaults to AniSync", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, appName: "<b>Mine</b>" });
  assert.ok(mail.html.includes("&lt;b&gt;Mine&lt;/b&gt;"));
  assert.ok(!mail.html.includes("<b>Mine</b>"));
  assert.match(renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, appName: "  " }).subject, /AniSync/);
});

test("subject never contains line breaks", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, appName: "A\r\nBcc: x@y.z" });
  assert.ok(!/[\r\n]/.test(mail.subject));
});

test("reset email states the one hour expiry", () => {
  assert.match(renderPasswordResetEmail({ locale: "en", url: URL_PLAIN }).text, /1 hour/);
  assert.match(renderPasswordResetEmail({ locale: "ru", url: URL_PLAIN }).text, /1 час/);
});

test("test email renders in both locales and escapes the app name", () => {
  const en = renderTestEmail({ locale: "en" });
  const ru = renderTestEmail({ locale: "ru" });
  assert.equal(en.subject, "AniSync test email");
  assert.equal(ru.subject, "Тестовое письмо от AniSync");
  assert.match(en.html, /SMTP is working/);
  assert.match(ru.text, /SMTP работает/);
  const escaped = renderTestEmail({ locale: "en", appName: "<i>x</i>" });
  assert.ok(!escaped.html.includes("<i>x</i>"));
});
