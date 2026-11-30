import { z } from "zod";
import { SETTINGS_KEYS } from "@/lib/constants";

/** Pure SMTP settings rules, shared by the settings API, the mail sender and the admin form. No database access. */

export const SMTP_SECURE_MODES = ["none", "starttls", "tls"] as const;
export type SmtpSecureMode = (typeof SMTP_SECURE_MODES)[number];

export const SMTP_PORT_MIN = 1;
export const SMTP_PORT_MAX = 65535;
export const SMTP_DEFAULT_PORT = 587;

const ADDRESS_PATTERN = /^[^\s@<>]+@[^\s@<>]+$/;

/** Accepts "user@example.com" or "Display Name <user@example.com>". Returns the bare address, or null. */
export function parseMailAddress(raw: string): string | null {
  const value = raw.trim();
  const named = /^(.*)<([^<>]+)>$/.exec(value);
  const address = named ? named[2].trim() : value;
  if (named && named[1].includes("@")) return null;
  return ADDRESS_PATTERN.test(address) ? address : null;
}

/** Strict decimal port check. Returns the number, or null when out of range or not an integer. */
export function parseSmtpPort(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d{1,5}$/.test(value)) return null;
  const port = Number(value);
  return port >= SMTP_PORT_MIN && port <= SMTP_PORT_MAX ? port : null;
}

/** Raw stored values keyed by settings key (null or missing when unset). */
export type SmtpStoredValues = Record<string, string | null | undefined>;

/** Configured means: a host, a valid port and a valid From address. Credentials are optional (some relays need none). */
export function isSmtpConfigured(values: SmtpStoredValues): boolean {
  const host = (values[SETTINGS_KEYS.SMTP_HOST] ?? "").trim();
  const port = parseSmtpPort(values[SETTINGS_KEYS.SMTP_PORT] ?? "");
  const from = parseMailAddress(values[SETTINGS_KEYS.SMTP_FROM] ?? "");
  return host !== "" && port !== null && from !== null;
}

/** Shape of the SMTP fields accepted by PUT /api/settings. Every field is optional so partial updates still work. */
export const smtpSettingsShape = {
  smtp_host: z.string().trim().max(253, "SMTP host is too long").optional(),
  smtp_port: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .optional(),
  smtp_secure: z.enum(SMTP_SECURE_MODES, { message: "Encryption must be none, starttls or tls" }).optional(),
  smtp_user: z.string().trim().max(320, "SMTP user is too long").optional(),
  // Not trimmed: passwords may legitimately contain spaces. Empty means "keep the stored password".
  smtp_password: z.string().max(1024, "SMTP password is too long").optional(),
  smtp_from: z.string().trim().max(320, "From address is too long").optional(),
};

type SmtpBody = {
  smtp_host?: string;
  smtp_port?: string;
  smtp_from?: string;
};

/**
 * Cross-field rules, run on the parsed body. Empty host means "not configured" and is allowed on its own.
 * Once a host is set, a valid port and a From address are required.
 */
export function refineSmtpSettings(body: SmtpBody, ctx: z.RefinementCtx): void {
  const host = (body.smtp_host ?? "").trim();
  const port = body.smtp_port ?? "";
  const from = (body.smtp_from ?? "").trim();

  if (port !== "" && parseSmtpPort(port) === null) {
    ctx.addIssue({ code: "custom", path: ["smtp_port"], message: "SMTP port must be a number from 1 to 65535" });
  }
  if (from !== "" && parseMailAddress(from) === null) {
    ctx.addIssue({ code: "custom", path: ["smtp_from"], message: "From address must be an email, e.g. AniSync <no-reply@example.com>" });
  }
  if (host !== "") {
    if (parseSmtpPort(port) === null) {
      ctx.addIssue({ code: "custom", path: ["smtp_port"], message: "SMTP port is required when a host is set" });
    }
    if (from === "") {
      ctx.addIssue({ code: "custom", path: ["smtp_from"], message: "From address is required when a host is set" });
    }
  }
}

/** Resolved transport settings for the mailer. Password is kept here only and never logged or returned. */
export type SmtpConfig = {
  host: string;
  port: number;
  secure: SmtpSecureMode;
  user: string;
  password: string;
  from: string;
};

export function smtpConfigFromValues(values: SmtpStoredValues): SmtpConfig | null {
  if (!isSmtpConfigured(values)) return null;
  const port = parseSmtpPort(values[SETTINGS_KEYS.SMTP_PORT] ?? "");
  const secure = values[SETTINGS_KEYS.SMTP_SECURE];
  return {
    host: (values[SETTINGS_KEYS.SMTP_HOST] ?? "").trim(),
    port: port as number,
    secure: (SMTP_SECURE_MODES as readonly string[]).includes(secure ?? "") ? (secure as SmtpSecureMode) : "starttls",
    user: (values[SETTINGS_KEYS.SMTP_USER] ?? "").trim(),
    password: values[SETTINGS_KEYS.SMTP_PASSWORD] ?? "",
    from: (values[SETTINGS_KEYS.SMTP_FROM] ?? "").trim(),
  };
}
