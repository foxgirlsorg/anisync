"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { addToast, Button, Card, CardBody, CardFooter, CardHeader, Chip, Input, Skeleton, Snippet, Tab, Tabs } from "@heroui/react";
import { CircleCheck, CircleDashed, KeyRound, Link2, Save, ShieldCheck } from "lucide-react";
import { SERVICE_LABELS, ServiceId } from "@/lib/constants";

// AniLiberty has no client credentials here; its connect flow is added in a later step.
type OAuthServiceId = Exclude<ServiceId, "ANILIBERTY">;

type Settings = {
  mal_client_id: string | null;
  mal_client_secret: string | null;
  anilist_client_id: string | null;
  anilist_client_secret: string | null;
  shikimori_client_id: string | null;
  shikimori_client_secret: string | null;
  shikimori_app_name: string | null;
};

type Values = {
  [K in keyof Settings]: string;
};

const EMPTY: Values = {
  mal_client_id: "",
  mal_client_secret: "",
  anilist_client_id: "",
  anilist_client_secret: "",
  shikimori_client_id: "",
  shikimori_client_secret: "",
  shikimori_app_name: "",
};

const PROVIDERS: OAuthServiceId[] = ["MAL", "ANILIST", "SHIKIMORI"];

const PROVIDER_KEYS: Record<OAuthServiceId, { id: keyof Values; secret: keyof Values }> = {
  MAL: { id: "mal_client_id", secret: "mal_client_secret" },
  ANILIST: { id: "anilist_client_id", secret: "anilist_client_secret" },
  SHIKIMORI: { id: "shikimori_client_id", secret: "shikimori_client_secret" },
};

const CONFIGURED_KEY: Record<OAuthServiceId, string> = {
  MAL: "mal",
  ANILIST: "anilist",
  SHIKIMORI: "shikimori",
};

function subscribeNoop() {
  return () => {};
}

export default function IntegrationsForm() {
  const t = useTranslations("admin.integrations");
  const [values, setValues] = useState<Values>(EMPTY);
  const [configured, setConfigured] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<OAuthServiceId>("MAL");
  // Empty on the server, the real origin on the client (no effect needed).
  const origin = useSyncExternalStore(subscribeNoop, () => window.location.origin, () => "");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => {
        // /api/settings reports unset/secret fields as null; coalesce to ""
        // so re-saving the form doesn't send null back for untouched fields.
        const settings: Record<string, string | null> = data.settings ?? {};
        setValues({
          ...EMPTY,
          ...Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, v ?? ""])),
        });
        setConfigured(data.configured ?? {});
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("saveFailed"));
      addToast({ title: t("saved"), color: "success", variant: "flat" });
    } catch (err) {
      addToast({ title: t("saveFailed"), description: (err as Error).message, color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  function set(key: keyof Values, value: string) {
    setValues((s) => ({ ...s, [key]: value }));
  }

  return (
    <section aria-labelledby="integrations-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <h2 id="integrations-heading" className="flex items-center gap-2 font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {t("title")}
          </h2>
          <p className="text-sm text-default-500">{t("description")}</p>
        </CardHeader>

        <CardBody className="gap-5 px-5 pb-5 pt-4">
          {loading ? (
            <div className="flex flex-col gap-4" aria-hidden="true">
              <Skeleton className="h-9 w-full max-w-md rounded-medium" />
              <Skeleton className="h-16 w-full rounded-medium" />
              <Skeleton className="h-10 w-full rounded-medium" />
              <Skeleton className="h-10 w-full rounded-medium" />
            </div>
          ) : loadFailed ? (
            <p className="text-sm text-danger">{t("loadFailed")}</p>
          ) : (
            <Tabs
              aria-label={t("title")}
              selectedKey={tab}
              onSelectionChange={(key) => setTab(key as OAuthServiceId)}
              variant="underlined"
              color="primary"
              classNames={{
                tabList: "w-full gap-4 border-b border-divider p-0 overflow-x-auto flex-nowrap",
                tab: "h-11 px-1 w-auto shrink-0",
                cursor: "w-full bg-primary",
                tabContent: "text-sm group-data-[selected=true]:text-primary",
              }}
            >
              {PROVIDERS.map((service) => {
                const isConfigured = Boolean(configured[CONFIGURED_KEY[service]]);
                const status = isConfigured ? t("configured") : t("notConfigured");
                return (
                  <Tab
                    key={service}
                    title={
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        {SERVICE_LABELS[service]}
                        <span
                          role="img"
                          aria-label={status}
                          title={status}
                          className={`h-2 w-2 shrink-0 rounded-full sm:hidden ${isConfigured ? "bg-success" : "bg-default-400"}`}
                        />
                        <Chip
                          size="sm"
                          variant="flat"
                          className="hidden sm:inline-flex"
                          color={isConfigured ? "success" : "default"}
                          startContent={
                            isConfigured ? (
                              <CircleCheck size={12} strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <CircleDashed size={12} strokeWidth={1.75} aria-hidden="true" />
                            )
                          }
                        >
                          {status}
                        </Chip>
                      </span>
                    }
                  >
                    <ProviderPanel
                      service={service}
                      values={values}
                      isConfigured={isConfigured}
                      origin={origin}
                      onChange={set}
                    />
                  </Tab>
                );
              })}
            </Tabs>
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
              isDisabled={saving}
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

function ProviderPanel({
  service,
  values,
  isConfigured,
  origin,
  onChange,
}: {
  service: OAuthServiceId;
  values: Values;
  isConfigured: boolean;
  origin: string;
  onChange: (key: keyof Values, value: string) => void;
}) {
  const t = useTranslations("admin.integrations");
  const keys = PROVIDER_KEYS[service];
  const redirectUri = `${origin}/api/connections/${service}/callback`;

  return (
    <div className="flex flex-col gap-4 pt-2">
      <p className="text-sm text-default-500">{t(`help.${service.toLowerCase()}`)}</p>

      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Link2 size={14} strokeWidth={1.75} aria-hidden="true" />
          {t("redirectUri")}
        </span>
        <div className="min-w-0 max-w-full">
          {origin ? (
            <Snippet
              hideSymbol
              size="sm"
              codeString={redirectUri}
              className="max-w-full bg-default-100"
              classNames={{ pre: "min-w-0 break-all whitespace-normal font-mono text-xs" }}
            >
              {redirectUri}
            </Snippet>
          ) : (
            <Skeleton className="h-9 w-full rounded-medium" />
          )}
        </div>
        <p className="text-xs text-default-500">{t("redirectHint")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t("clientId")}
          labelPlacement="outside"
          variant="bordered"
          value={values[keys.id]}
          onValueChange={(v) => onChange(keys.id, v)}
          autoComplete="off"
          spellCheck="false"
        />
        <Input
          type="password"
          label={t("clientSecret")}
          labelPlacement="outside"
          variant="bordered"
          value={values[keys.secret]}
          onValueChange={(v) => onChange(keys.secret, v)}
          placeholder={isConfigured ? t("secretKept") : undefined}
          autoComplete="new-password"
          spellCheck="false"
          description={isConfigured ? t("secretKeepHelp") : undefined}
        />
      </div>

      {service === "SHIKIMORI" && (
        <Input
          label={t("appName")}
          labelPlacement="outside"
          variant="bordered"
          value={values.shikimori_app_name}
          onValueChange={(v) => onChange("shikimori_app_name", v)}
          placeholder="AniSync"
          description={t("appNameHelp")}
        />
      )}
    </div>
  );
}
