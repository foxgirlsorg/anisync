import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  isSmtpConfigured,
  parseMailAddress,
  parseSmtpPort,
  refineSmtpSettings,
  smtpConfigFromValues,
  smtpSettingsShape,
} from "@/lib/smtpSettings";
import { smtpTransportOptions } from "@/lib/mail";

const schema = z.object(smtpSettingsShape).superRefine((v, ctx) => refineSmtpSettings(v, ctx));

function firstError(input: unknown): string | null {
  const parsed = schema.safeParse(input);
  return parsed.success ? null : parsed.error.issues[0].message;
}

test("port accepts 1 to 65535 integers only", () => {
  assert.equal(parseSmtpPort("1"), 1);
  assert.equal(parseSmtpPort(" 587 "), 587);
  assert.equal(parseSmtpPort("65535"), 65535);
  for (const bad of ["0", "65536", "-1", "25.5", "abc", "", "123456"]) {
    assert.equal(parseSmtpPort(bad), null, `"${bad}" must be rejected`);
  }
});

test("from accepts a bare address or a named address", () => {
  assert.equal(parseMailAddress("no-reply@example.com"), "no-reply@example.com");
  assert.equal(parseMailAddress("AniSync <no-reply@example.com>"), "no-reply@example.com");
  assert.equal(parseMailAddress("<a@b.c>"), "a@b.c");
  assert.equal(parseMailAddress("not an address"), null);
  assert.equal(parseMailAddress("Name a@b.com <x@y.z>"), null);
  assert.equal(parseMailAddress(""), null);
});

test("empty host is allowed (mail stays off)", () => {
  assert.equal(firstError({ smtp_host: "", smtp_port: "", smtp_from: "" }), null);
  assert.equal(firstError({}), null);
});

test("host requires a valid port and a From address", () => {
  assert.equal(firstError({ smtp_host: "smtp.example.com", smtp_port: "587", smtp_from: "" }), "From address is required when a host is set");
  assert.equal(firstError({ smtp_host: "smtp.example.com", smtp_port: "", smtp_from: "a@b.c" }), "SMTP port is required when a host is set");
  assert.equal(firstError({ smtp_host: "smtp.example.com", smtp_port: "70000", smtp_from: "a@b.c" }), "SMTP port must be a number from 1 to 65535");
  assert.equal(firstError({ smtp_host: "smtp.example.com", smtp_port: 465, smtp_from: "AniSync <no-reply@example.com>" }), null);
});

test("invalid From and port are rejected even without a host", () => {
  assert.equal(firstError({ smtp_port: "0" }), "SMTP port must be a number from 1 to 65535");
  assert.equal(firstError({ smtp_from: "nope" }), "From address must be an email, e.g. AniSync <no-reply@example.com>");
});

test("encryption must be none, starttls or tls", () => {
  assert.equal(firstError({ smtp_secure: "ssl" }), "Encryption must be none, starttls or tls");
  for (const mode of ["none", "starttls", "tls"]) assert.equal(firstError({ smtp_secure: mode }), null);
});

test("numeric port is accepted and normalised to a string", () => {
  const parsed = schema.parse({ smtp_host: "h", smtp_port: 2525, smtp_from: "a@b.c" });
  assert.equal(parsed.smtp_port, "2525");
});

test("password is not trimmed and empty is allowed", () => {
  assert.equal(schema.parse({ smtp_password: "  pw  " }).smtp_password, "  pw  ");
  assert.equal(schema.parse({ smtp_password: "" }).smtp_password, "");
});

test("isSmtpConfigured needs host, port and From; credentials are optional", () => {
  assert.equal(isSmtpConfigured({ smtp_host: "h", smtp_port: "587", smtp_from: "a@b.c" }), true);
  assert.equal(isSmtpConfigured({ smtp_host: "h", smtp_port: "587", smtp_from: "a@b.c", smtp_user: "", smtp_password: null }), true);
  assert.equal(isSmtpConfigured({ smtp_host: "", smtp_port: "587", smtp_from: "a@b.c" }), false);
  assert.equal(isSmtpConfigured({ smtp_host: "h", smtp_port: "", smtp_from: "a@b.c" }), false);
  assert.equal(isSmtpConfigured({ smtp_host: "h", smtp_port: "587", smtp_from: "" }), false);
  assert.equal(isSmtpConfigured({}), false);
});

test("smtpConfigFromValues resolves secure mode with starttls as default", () => {
  const base = { smtp_host: " mail.example.com ", smtp_port: "465", smtp_from: "AniSync <no-reply@example.com>", smtp_password: "secret" };
  assert.equal(smtpConfigFromValues(base)?.secure, "starttls");
  assert.equal(smtpConfigFromValues({ ...base, smtp_secure: "tls" })?.secure, "tls");
  assert.equal(smtpConfigFromValues({ ...base, smtp_secure: "bogus" })?.secure, "starttls");
  assert.equal(smtpConfigFromValues({ ...base, smtp_secure: "none" })?.host, "mail.example.com");
  assert.equal(smtpConfigFromValues({ smtp_host: "" }), null);
});

test("transport options map each encryption mode and use 10 s timeouts without pooling", () => {
  const cfg = { host: "h", port: 587, user: "", password: "", from: "a@b.c" };
  const tls = smtpTransportOptions({ ...cfg, secure: "tls" });
  assert.equal(tls.secure, true);
  assert.equal(tls.requireTLS, false);
  assert.equal(tls.ignoreTLS, false);
  const starttls = smtpTransportOptions({ ...cfg, secure: "starttls" });
  assert.equal(starttls.secure, false);
  assert.equal(starttls.requireTLS, true);
  const none = smtpTransportOptions({ ...cfg, secure: "none" });
  assert.equal(none.ignoreTLS, true);
  assert.equal(none.requireTLS, false);
  for (const o of [tls, starttls, none]) {
    assert.equal(o.connectionTimeout, 10_000);
    assert.equal(o.greetingTimeout, 10_000);
    assert.equal(o.socketTimeout, 10_000);
    assert.equal(o.pool, false);
    assert.equal(o.auth, undefined, "no auth block without a username");
  }
  assert.deepEqual(smtpTransportOptions({ ...cfg, secure: "none", user: "u", password: "p" }).auth, { user: "u", pass: "p" });
});
