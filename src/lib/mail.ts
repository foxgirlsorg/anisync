import nodemailer from "nodemailer";
import { getSmtpConfig } from "@/lib/settings";
import type { SmtpConfig } from "@/lib/smtpSettings";
import { createLogger } from "@/lib/logger";

const log = createLogger("mail");

/** Short enough to fail fast on an unreachable relay, long enough for slow TLS handshakes. */
export const SMTP_TIMEOUT_MS = 10_000;

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type MailErrorCode = "notConfigured" | "sendFailed";

/** Error with a stable code the API can return. The message never contains credentials. */
export class MailError extends Error {
  constructor(
    readonly code: MailErrorCode,
    message: string
  ) {
    super(message);
    this.name = "MailError";
  }
}

export async function isMailConfigured(): Promise<boolean> {
  return (await getSmtpConfig()) !== null;
}

/** Transport options for a config. `none` disables STARTTLS upgrades; `starttls` requires them; `tls` connects encrypted. */
export function smtpTransportOptions(config: SmtpConfig) {
  return {
    host: config.host,
    port: config.port,
    secure: config.secure === "tls",
    requireTLS: config.secure === "starttls",
    ignoreTLS: config.secure === "none",
    auth: config.user ? { user: config.user, pass: config.password } : undefined,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
    pool: false,
  };
}

/** Removes the password from any text before it is logged or returned. */
function redact(text: string, config: SmtpConfig): string {
  let out = text;
  if (config.password) out = out.split(config.password).join("[redacted]");
  return out.slice(0, 300);
}

/** Sends one message through the given config. Opens and closes its own connection every time. */
export async function sendMailWithConfig(config: SmtpConfig, message: MailMessage): Promise<void> {
  const transporter = nodemailer.createTransport(smtpTransportOptions(config));
  try {
    await transporter.sendMail({
      from: config.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  } catch (err) {
    const raw = err instanceof Error ? err : new Error(String(err));
    const code = (err as { code?: unknown }).code;
    const safe = redact(raw.message || "unknown error", config);
    log.error("mail send failed", { code: typeof code === "string" ? code : undefined, message: safe, host: config.host, port: config.port });
    throw new MailError("sendFailed", safe);
  } finally {
    transporter.close();
  }
}

/** Sends one email using the SMTP settings stored in the admin panel. Throws MailError. */
export async function sendMail(message: MailMessage): Promise<void> {
  const config = await getSmtpConfig();
  if (!config) throw new MailError("notConfigured", "Email is not configured");
  await sendMailWithConfig(config, message);
}
