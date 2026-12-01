import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultTemplateText,
  EMAIL_PLACEHOLDERS,
  escapeHtml,
  messageTextToHtml,
  renderPasswordResetEmail,
  sampleTemplateValues,
} from "@/lib/mailTemplates";

const URL_PLAIN = "https://anisync.example/reset-password?token=abc_-X";
const URL_SPECIAL = 'https://anisync.example/reset-password?token=a%2Bb&x="1"';

test("blank overrides render exactly the built-in email", () => {
  const plain = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, name: "Ada" });
  const blank = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, name: "Ada", override: { subject: "  ", body: "" } });
  assert.deepEqual(blank, plain);
});

test("override subject substitutes placeholders and stays on one line", () => {
  const mail = renderPasswordResetEmail({
    locale: "en",
    url: URL_PLAIN,
    name: "Ada",
    override: { subject: "{appName}:\r\nreset for {name}" },
  });
  assert.equal(mail.subject, "AniSync: reset for Ada");
});

test("override body becomes escaped paragraphs with a clickable link", () => {
  const mail = renderPasswordResetEmail({
    locale: "en",
    url: URL_SPECIAL,
    name: '<img src=x onerror="alert(1)">',
    override: { body: "Hi {name},\n\nUse {link} within {expiresIn}.\nThanks, {appName}\n\n<b>bold</b>" },
  });
  assert.ok(!mail.html.includes("<img"), "name is escaped");
  assert.ok(mail.html.includes("Hi &lt;img src=x onerror=&quot;alert(1)&quot;&gt;,"));
  assert.ok(mail.html.includes("&lt;b&gt;bold&lt;/b&gt;"), "literal markup in the message is escaped");
  assert.ok(!mail.html.includes("<b>bold</b>"));
  assert.ok(
    mail.html.includes(`<a href="${escapeHtml(URL_SPECIAL)}" target="_blank"`),
    "link is clickable with an attribute-escaped href"
  );
  assert.ok(!mail.html.includes('x="1"'), "raw quotes from the url never reach the html");
  assert.ok(mail.html.includes("1 hour"), "expiresIn is filled in");
  assert.ok(mail.html.includes("<br>Thanks, AniSync</p>"), "single newlines become line breaks");
  assert.ok(mail.text.includes(`Use ${URL_SPECIAL} within 1 hour.`), "text keeps the raw url");
});

test("override body cannot inject markup through the link value", () => {
  const mail = renderPasswordResetEmail({
    locale: "en",
    url: 'https://x.test/"><script>alert(1)</script>',
    override: { body: "Reset: {link}" },
  });
  assert.ok(!mail.html.includes("<script>"));
  assert.ok(mail.html.includes("&lt;script&gt;"));
});

test("unknown placeholders are kept literally and escaped", () => {
  const mail = renderPasswordResetEmail({ locale: "en", url: URL_PLAIN, override: { body: "{nope} {link}" } });
  assert.ok(mail.html.includes("{nope}"));
  assert.ok(mail.text.startsWith(`{nope} ${URL_PLAIN}`));
});

test("override body is plain text in the text version, with the footer appended", () => {
  const mail = renderPasswordResetEmail({ locale: "ru", url: URL_PLAIN, name: "Иван", override: { body: "Привет, {name}!\n{link}" } });
  assert.equal(mail.text.split("\n\n")[0], `Привет, Иван!\n${URL_PLAIN}`);
  assert.match(mail.text, /Вы получили это письмо/);
});

test("default message text keeps every placeholder the editor offers", () => {
  for (const locale of ["en", "ru"] as const) {
    const body = defaultTemplateText("passwordReset", locale, "body");
    const subject = defaultTemplateText("passwordReset", locale, "subject");
    for (const key of EMAIL_PLACEHOLDERS.passwordReset) {
      if (key === "name") continue; // only the body greeting uses the name
      assert.ok(body.includes(`{${key}}`) || subject.includes(`{${key}}`), `${locale} default uses {${key}}`);
    }
    assert.ok(body.includes("{link}"));
    assert.ok(body.includes("{name}"));
  }
});

test("every placeholder has a sample value", () => {
  const samples = sampleTemplateValues("en");
  for (const key of EMAIL_PLACEHOLDERS.passwordReset) {
    assert.ok(typeof samples[key] === "string" && samples[key].length > 0, `sample for ${key}`);
  }
});

test("messageTextToHtml splits paragraphs on blank lines and keeps line breaks", () => {
  const html = messageTextToHtml("one\ntwo\n\nthree", {});
  assert.equal(html.split("\n").length, 2);
  assert.ok(html.includes("one<br>two"));
  assert.ok(html.includes(">three</p>"));
});
