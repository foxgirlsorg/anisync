"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { addToast, Button, Card, CardBody, CardFooter, CardHeader, Chip, Input, Select, SelectItem, Skeleton, Tab, Tabs, Textarea } from "@heroui/react";
import { Eye, FileText, RotateCcw, Save } from "lucide-react";
import { locales, localeLabels, type Locale } from "@/i18n/config";
import { applyPlaceholders } from "@/lib/emailPlaceholders";

type LocaleData = {
  locale: Locale;
  defaults: { subject: string; body: string };
  overrides: { subject: string | null; body: string | null };
  samples: Record<string, string>;
};

type TemplateData = {
  kind: string;
  placeholders: string[];
  requiredPlaceholders: string[];
  locales: LocaleData[];
};

type TemplatesResponse = {
  templates: TemplateData[];
  limits: { subject: number; body: number };
};

type Draft = { subject: string; body: string };

/** Error codes the save endpoint can return. Anything else shows the generic message. */
const KNOWN_ERRORS = new Set(["subjectTooLong", "bodyTooLong", "linkRequired", "invalid"]);

async function loadTemplates(): Promise<TemplatesResponse> {
  const res = await fetch("/api/admin/email-templates");
  if (!res.ok) throw new Error();
  return res.json();
}

export default function EmailTemplatesForm() {
  const t = useTranslations("admin.emailTemplates");
  const [data, setData] = useState<TemplatesResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [kind, setKind] = useState("passwordReset");
  const [locale, setLocale] = useState<Locale>("en");
  /** Unsaved edits per "kind:locale". Missing entries show the saved or built-in text. */
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function reload() {
    return loadTemplates().then(setData);
  }

  useEffect(() => {
    loadTemplates()
      .then((loaded) => {
        setData(loaded);
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true));
  }, []);

  const templates = data?.templates ?? [];
  const current = templates.find((item) => item.kind === kind) ?? templates[0];
  const localeData = current?.locales.find((item) => item.locale === locale);
  const draftKey = `${current?.kind ?? kind}:${locale}`;
  const base = localeData?.defaults ?? { subject: "", body: "" };
  const draft: Draft = drafts[draftKey] ?? {
    subject: localeData?.overrides.subject ?? base.subject,
    body: localeData?.overrides.body ?? base.body,
  };
  const customized = Boolean(localeData?.overrides.subject || localeData?.overrides.body);
  const limits = data?.limits ?? { subject: 200, body: 5000 };

  function setDraft(patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [draftKey]: { ...draft, ...patch } }));
  }

  const subjectTooLong = draft.subject.length > limits.subject;
  const bodyTooLong = draft.body.length > limits.body;
  const linkMissing =
    draft.body.trim() !== "" && (current?.requiredPlaceholders ?? []).some((key) => !draft.body.includes(`{${key}}`));
  const invalid = subjectTooLong || bodyTooLong || linkMissing;

  const samples = localeData?.samples ?? {};
  const previewSubject = applyPlaceholders(draft.subject.trim() ? draft.subject : base.subject, samples);
  const previewBody = applyPlaceholders(draft.body.trim() ? draft.body : base.body, samples);

  /** Inserts a placeholder at the caret in the message, then puts the caret after it. */
  function insertPlaceholder(name: string) {
    const token = `{${name}}`;
    const el = bodyRef.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? start;
    setDraft({ body: draft.body.slice(0, start) + token + draft.body.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function save() {
    if (!current) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/email-templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: current.kind, locale, subject: draft.subject, body: draft.body }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = typeof body.error === "string" && KNOWN_ERRORS.has(body.error) ? body.error : "unknown";
        throw new Error(t(`errors.${code}`));
      }
      addToast({ title: t("saved"), color: "success", variant: "flat" });
      // A failed refresh must not report the (successful) save as failed.
      reload().catch(() => undefined);
    } catch (err) {
      addToast({ title: t("saveFailed"), description: (err as Error).message, color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  async function resetToDefault() {
    if (!current) return;
    setResetting(true);
    try {
      const params = new URLSearchParams({ kind: current.kind, locale });
      const res = await fetch(`/api/admin/email-templates?${params.toString()}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setDrafts((prev) => ({ ...prev, [draftKey]: { subject: base.subject, body: base.body } }));
      addToast({ title: t("resetDone"), color: "success", variant: "flat" });
      reload().catch(() => undefined);
    } catch {
      addToast({ title: t("resetFailed"), color: "danger", variant: "flat" });
    } finally {
      setResetting(false);
    }
  }

  return (
    <section aria-labelledby="email-templates-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <h2 id="email-templates-heading" className="flex items-center gap-2 font-medium">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
              </span>
              {t("title")}
            </h2>
            {data && current && (
              <Chip size="sm" variant="flat" color={customized ? "primary" : "default"}>
                {customized ? t("customized") : t("builtIn")}
              </Chip>
            )}
          </div>
          <p className="text-sm text-default-500">{t("description")}</p>
        </CardHeader>

        <CardBody className="gap-5 px-5 pb-5 pt-4">
          {!data && !loadFailed ? (
            <div className="flex flex-col gap-4" aria-hidden="true">
              <Skeleton className="h-10 w-full rounded-medium" />
              <Skeleton className="h-10 w-full rounded-medium" />
              <Skeleton className="h-40 w-full rounded-medium" />
            </div>
          ) : loadFailed || !current ? (
            <p className="text-sm text-danger">{t("loadFailed")}</p>
          ) : (
            <>
              {templates.length > 1 && (
                <Select
                  label={t("kind")}
                  labelPlacement="outside"
                  variant="bordered"
                  selectedKeys={[current.kind]}
                  disallowEmptySelection
                  onSelectionChange={(keys) => {
                    const next = Array.from(keys)[0];
                    if (typeof next === "string") setKind(next);
                  }}
                >
                  {templates.map((item) => (
                    <SelectItem key={item.kind}>{t(`kinds.${item.kind}`)}</SelectItem>
                  ))}
                </Select>
              )}

              <Tabs
                variant="underlined"
                aria-label={t("language")}
                selectedKey={locale}
                onSelectionChange={(key) => {
                  const next = locales.find((item) => item === key);
                  if (next) setLocale(next);
                }}
              >
                {locales.map((item) => (
                  <Tab key={item} title={localeLabels[item]} />
                ))}
              </Tabs>

              <div className="flex flex-col gap-1">
                <Input
                  label={t("subject")}
                  labelPlacement="outside"
                  variant="bordered"
                  value={draft.subject}
                  onValueChange={(v) => setDraft({ subject: v })}
                  description={t("subjectHelp")}
                  isInvalid={subjectTooLong}
                  errorMessage={subjectTooLong ? t("errors.subjectTooLong") : undefined}
                  autoComplete="off"
                />
                <p className="self-end text-xs text-default-500">
                  {t("count", { count: String(draft.subject.length), max: String(limits.subject) })}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <div>
                  <h3 className="text-sm font-medium">{t("placeholders")}</h3>
                  <p className="text-xs text-default-500">{t("placeholdersHelp")}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {current.placeholders.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => insertPlaceholder(name)}
                      title={t(`placeholderNames.${name}`)}
                      aria-label={`${t(`placeholderNames.${name}`)}: {${name}}`}
                      className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Chip size="sm" variant="flat" color="primary" className="cursor-pointer">
                        {`{${name}}`}
                      </Chip>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <Textarea
                  ref={bodyRef}
                  label={t("body")}
                  labelPlacement="outside"
                  variant="bordered"
                  minRows={6}
                  value={draft.body}
                  onValueChange={(v) => setDraft({ body: v })}
                  description={t("bodyHelp")}
                  isInvalid={bodyTooLong || linkMissing}
                  errorMessage={bodyTooLong ? t("errors.bodyTooLong") : linkMissing ? t("errors.linkRequired") : undefined}
                />
                <p className="self-end text-xs text-default-500">
                  {t("count", { count: String(draft.body.length), max: String(limits.body) })}
                </p>
              </div>

              <div className="flex flex-col gap-2 rounded-medium border border-divider bg-default-50 p-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium">
                    <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("preview")}
                  </h3>
                  <p className="text-xs text-default-500">{t("previewHelp")}</p>
                </div>
                <p className="break-words text-sm font-medium">{previewSubject}</p>
                <p className="whitespace-pre-line break-words text-sm text-default-600">{previewBody}</p>
              </div>
            </>
          )}
        </CardBody>

        {data && current && !loadFailed && (
          <CardFooter className="flex flex-col gap-3 px-5 pb-5 pt-0 sm:flex-row sm:items-center sm:justify-end">
            <Button
              variant="bordered"
              isLoading={resetting}
              isDisabled={resetting || saving}
              startContent={!resetting && <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />}
              onPress={resetToDefault}
            >
              {resetting ? t("resetting") : t("reset")}
            </Button>
            <Button
              color="primary"
              isLoading={saving}
              isDisabled={saving || resetting || invalid}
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
