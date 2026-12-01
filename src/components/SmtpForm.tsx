"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { addToast, Button, Card, CardBody, CardFooter, CardHeader, Chip, Input, Select, SelectItem, Skeleton } from "@heroui/react";
import { CircleCheck, CircleDashed, Mail, Save, Send, ShieldCheck } from "lucide-react";
import {
  parseMailAddress,
  parseSmtpPort,
  SMTP_DEFAULT_PORT,
  SMTP_SECURE_MODES,
  type SmtpSecureMode,
} from "@/lib/smtpSettings";

type Values = {
  smtp_host: string;
  smtp_port: string;
  smtp_secure: SmtpSecureMode;
  smtp_user: string;
  /** Empty means "keep the stored password". Never loaded from the server. */
  smtp_password: string;
  smtp_from: string;
};

type SettingsResponse = {
  settings?: Partial<Record<keyof Omit<Values, "smtp_password">, string | null>>;
  configured?: { smtp?: boolean };
  smtpPasswordSet?: boolean;
};

const EMPTY: Values = {
  smtp_host: "",
  smtp_port: "",
  smtp_secure: "starttls",
  smtp_user: "",
  smtp_password: "",
  smtp_from: "",
};

/** Error codes the server can return from the test endpoint. Anything else shows the generic message. */
const KNOWN_ERRORS = new Set(["notConfigured", "sendFailed", "recipientRequired", "invalidRecipient"]);

export default function SmtpForm() {
  const t = useTranslations("admin.smtp");
  const [values, setValues] = useState<Values>(EMPTY);
  const [passwordSet, setPasswordSet] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);

  function applySettings(data: SettingsResponse) {
    const s = data.settings ?? {};
    const secure = SMTP_SECURE_MODES.find((m) => m === s.smtp_secure) ?? "starttls";
    setValues({
      smtp_host: s.smtp_host ?? "",
      smtp_port: s.smtp_port ?? String(SMTP_DEFAULT_PORT),
      smtp_secure: secure,
      smtp_user: s.smtp_user ?? "",
      smtp_password: "",
      smtp_from: s.smtp_from ?? "",
    });
    setPasswordSet(Boolean(data.smtpPasswordSet));
    setConfigured(Boolean(data.configured?.smtp));
    setLoadFailed(false);
  }

  async function fetchSettings(): Promise<SettingsResponse> {
    const res = await fetch("/api/settings");
    if (!res.ok) throw new Error();
    return res.json();
  }

  useEffect(() => {
    fetchSettings()
      .then(applySettings)
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, []);

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((s) => ({ ...s, [key]: value }));
  }

  const fromTrimmed = values.smtp_from.trim();
  const fromInvalid = fromTrimmed !== "" && parseMailAddress(fromTrimmed) === null;
  const portInvalid = values.smtp_port.trim() !== "" && parseSmtpPort(values.smtp_port) === null;
  const hostSet = values.smtp_host.trim() !== "";
  const hostNeedsFrom = hostSet && fromTrimmed === "";
  const hostNeedsPort = hostSet && parseSmtpPort(values.smtp_port) === null;
  const invalid = fromInvalid || portInvalid || hostNeedsFrom || hostNeedsPort;

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          smtp_host: values.smtp_host.trim(),
          smtp_port: values.smtp_port.trim(),
          smtp_secure: values.smtp_secure,
          smtp_user: values.smtp_user.trim(),
          smtp_password: values.smtp_password,
          smtp_from: fromTrimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("saveFailed"));
      addToast({ title: t("saved"), color: "success", variant: "flat" });
      // Refresh the status chip. A failed refresh must not report the (successful) save as failed.
      fetchSettings().then(applySettings).catch(() => undefined);
    } catch (err) {
      addToast({ title: t("saveFailed"), description: (err as Error).message, color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    try {
      const res = await fetch("/api/admin/smtp-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testTo.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const code = typeof data.error === "string" && KNOWN_ERRORS.has(data.error) ? data.error : "unknown";
        throw new Error(t(`errors.${code}`));
      }
      addToast({ title: t("testSent", { to: data.to }), color: "success", variant: "flat" });
    } catch (err) {
      addToast({ title: t("testFailed"), description: (err as Error).message, color: "danger", variant: "flat" });
    } finally {
      setTesting(false);
    }
  }

  const statusText = configured ? t("configured") : t("notConfigured");

  return (
    <section aria-labelledby="smtp-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <h2 id="smtp-heading" className="flex items-center gap-2 font-medium">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Mail size={16} strokeWidth={1.75} aria-hidden="true" />
              </span>
              {t("title")}
            </h2>
            {!loading && !loadFailed && (
              <Chip
                size="sm"
                variant="flat"
                color={configured ? "success" : "default"}
                startContent={
                  configured ? (
                    <CircleCheck size={12} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <CircleDashed size={12} strokeWidth={1.75} aria-hidden="true" />
                  )
                }
              >
                {statusText}
              </Chip>
            )}
          </div>
          <p className="text-sm text-default-500">{t("description")}</p>
        </CardHeader>

        <CardBody className="gap-5 px-5 pb-5 pt-4">
          {loading ? (
            <div className="flex flex-col gap-4" aria-hidden="true">
              <Skeleton className="h-10 w-full rounded-medium" />
              <Skeleton className="h-10 w-full rounded-medium" />
              <Skeleton className="h-10 w-full rounded-medium" />
            </div>
          ) : loadFailed ? (
            <p className="text-sm text-danger">{t("loadFailed")}</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                <Input
                  label={t("host")}
                  labelPlacement="outside"
                  variant="bordered"
                  value={values.smtp_host}
                  onValueChange={(v) => set("smtp_host", v)}
                  placeholder="smtp.example.com"
                  autoComplete="off"
                  spellCheck="false"
                />
                <Input
                  label={t("port")}
                  labelPlacement="outside"
                  variant="bordered"
                  inputMode="numeric"
                  value={values.smtp_port}
                  onValueChange={(v) => set("smtp_port", v)}
                  placeholder={String(SMTP_DEFAULT_PORT)}
                  isInvalid={portInvalid || hostNeedsPort}
                  autoComplete="off"
                />
              </div>

              <Select
                label={t("secure")}
                labelPlacement="outside"
                variant="bordered"
                selectedKeys={[values.smtp_secure]}
                disallowEmptySelection
                onSelectionChange={(keys) => {
                  const next = Array.from(keys)[0];
                  const mode = SMTP_SECURE_MODES.find((m) => m === next);
                  if (mode) set("smtp_secure", mode);
                }}
              >
                <SelectItem key="none">{t("secureNone")}</SelectItem>
                <SelectItem key="starttls">{t("secureStarttls")}</SelectItem>
                <SelectItem key="tls">{t("secureTls")}</SelectItem>
              </Select>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label={t("user")}
                  labelPlacement="outside"
                  variant="bordered"
                  value={values.smtp_user}
                  onValueChange={(v) => set("smtp_user", v)}
                  autoComplete="off"
                  spellCheck="false"
                />
                <Input
                  type="password"
                  label={t("password")}
                  labelPlacement="outside"
                  variant="bordered"
                  value={values.smtp_password}
                  onValueChange={(v) => set("smtp_password", v)}
                  placeholder={passwordSet ? t("passwordKept") : undefined}
                  description={passwordSet ? t("passwordKeepHelp") : undefined}
                  autoComplete="new-password"
                  spellCheck="false"
                />
              </div>

              <Input
                label={t("from")}
                labelPlacement="outside"
                variant="bordered"
                value={values.smtp_from}
                onValueChange={(v) => set("smtp_from", v)}
                placeholder="AniSync <no-reply@example.com>"
                description={t("fromHelp")}
                isInvalid={fromInvalid || hostNeedsFrom}
                autoComplete="off"
                spellCheck="false"
              />

              <div className="flex flex-col gap-3 border-t border-divider pt-5">
                <div>
                  <h3 className="text-sm font-medium">{t("testTitle")}</h3>
                  <p className="text-xs text-default-500">{t("testHelp")}</p>
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <Input
                      type="email"
                      label={t("testTo")}
                      labelPlacement="outside"
                      variant="bordered"
                      size="md"
                      value={testTo}
                      onValueChange={setTestTo}
                      placeholder="you@example.com"
                      autoComplete="off"
                      className="sm:max-w-sm"
                    />
                    <Button
                      size="md"
                      variant="bordered"
                      className="h-10 sm:shrink-0"
                      isLoading={testing}
                      isDisabled={testing || !configured}
                      startContent={!testing && <Send size={16} strokeWidth={1.75} aria-hidden="true" />}
                      onPress={sendTest}
                    >
                      {testing ? t("testSending") : t("testButton")}
                    </Button>
                  </div>
                  <p className="text-xs text-default-500">{t("testToHelp")}</p>
                </div>
              </div>
            </>
          )}
        </CardBody>

        {!loading && !loadFailed && (
          <CardFooter className="flex flex-col gap-3 px-5 pb-5 pt-0 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-xs text-default-500">
              <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              {t("secretsNote")}
            </p>
            <Button
              color="primary"
              fullWidth
              className="sm:w-fit"
              isLoading={saving}
              isDisabled={saving || invalid}
              startContent={!saving && <Save size={16} strokeWidth={1.75} aria-hidden="true" />}
              onPress={save}
            >
              {saving ? t("saving") : t("save")}
            </Button>
          </CardFooter>
        )}
      </Card>
    </section>
  );
}
