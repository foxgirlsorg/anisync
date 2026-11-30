"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { addToast, Card, CardBody, CardHeader, Select, SelectItem, Skeleton, Switch } from "@heroui/react";
import { Globe, Languages, Scan } from "lucide-react";
import { defaultLocale, isLocale, locales, localeLabels, type Locale } from "@/i18n/config";
import { SETTINGS_KEYS } from "@/lib/constants";

export default function LocaleSettings() {
  const t = useTranslations("admin");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  // Missing or unset means auto-detection is on (matches src/i18n/request.ts).
  const [detect, setDetect] = useState(true);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => {
        const settings = data.settings ?? {};
        const configured = settings[SETTINGS_KEYS.DEFAULT_LOCALE];
        setLocale(isLocale(configured) ? configured : defaultLocale);
        setDetect(settings[SETTINGS_KEYS.AUTO_DETECT_LOCALE] !== "false");
      })
      .catch(() => addToast({ title: t("language.loadFailed"), color: "danger", variant: "flat" }))
      .finally(() => setLoading(false));
  }, [t]);

  async function save(body: Record<string, string | boolean>, revert: () => void) {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      addToast({ title: t("language.saved"), color: "success", variant: "flat" });
    } catch {
      revert();
      addToast({ title: t("language.saveFailed"), color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  function changeLocale(next: Locale) {
    const previous = locale;
    setLocale(next);
    void save({ default_locale: next }, () => setLocale(previous));
  }

  function changeDetect(next: boolean) {
    const previous = detect;
    setDetect(next);
    void save({ auto_detect_locale: next }, () => setDetect(previous));
  }

  return (
    <section aria-labelledby="language-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <h2 id="language-heading" className="flex items-center gap-2 font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Languages size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {t("language.title")}
          </h2>
          <p className="text-sm text-default-500">{t("language.description")}</p>
        </CardHeader>

        <CardBody className="gap-5 px-5 pb-5 pt-4">
          {loading ? (
            <div className="flex flex-col gap-4" aria-hidden="true">
              <Skeleton className="h-14 w-full rounded-medium" />
              <Skeleton className="h-14 w-full rounded-medium" />
            </div>
          ) : (
            <>
              <Select
                label={t("language.defaultLabel")}
                labelPlacement="outside"
                description={t("language.defaultHelp")}
                variant="bordered"
                startContent={<Globe size={16} strokeWidth={1.75} aria-hidden="true" className="text-default-500" />}
                selectedKeys={[locale]}
                disallowEmptySelection
                isDisabled={saving}
                onSelectionChange={(keys) => {
                  const next = Array.from(keys)[0];
                  if (isLocale(next)) changeLocale(next);
                }}
              >
                {locales.map((code) => (
                  <SelectItem key={code}>{localeLabels[code]}</SelectItem>
                ))}
              </Select>

              <div className="flex items-start justify-between gap-4 rounded-medium border border-divider p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-default-100 text-foreground">
                    <Scan size={16} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span id="detect-label" className="text-sm font-medium">
                      {t("language.detectLabel")}
                    </span>
                    <span className="text-xs text-default-500">{t("language.detectHelp")}</span>
                  </div>
                </div>
                <Switch
                  aria-labelledby="detect-label"
                  isSelected={detect}
                  isDisabled={saving}
                  onValueChange={changeDetect}
                  className="shrink-0"
                />
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </section>
  );
}
