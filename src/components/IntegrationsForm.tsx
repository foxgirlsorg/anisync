"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { addToast, Button, Card, CardBody, CardFooter, CardHeader, Chip, Input, Skeleton, Snippet, Switch, Tab, Tabs } from "@heroui/react";
import { CircleCheck, CircleDashed, KeyRound, Link2, Save, ShieldCheck } from "lucide-react";
import { SERVICE_LABELS, SERVICES, ServiceId } from "@/lib/constants";

// AniLiberty has no client credentials here; it connects through a one-time device code.
// Logto has its own panel (OIDC endpoint, app id and secret, plus sign-in switches).
type OAuthServiceId = Exclude<ServiceId, "ANILIBERTY" | "LOGTO">;

/** Boolean Logto switches. Sent and read as real booleans, not strings. */
type LogtoFlags = {
  logto_enabled: boolean;
  logto_silent_login: boolean;
  logto_show_button: boolean;
  logto_allow_register: boolean;
};

type Settings = {
  mal_client_id: string | null;
  mal_client_secret: string | null;
  anilist_client_id: string | null;
  anilist_client_secret: string | null;
  shikimori_client_id: string | null;
  shikimori_client_secret: string | null;
  shikimori_app_name: string | null;
  aniliberty_api_base: string | null;
  logto_endpoint: string | null;
  logto_app_id: string | null;
};

/** GET /api/settings shape: text settings, the AniLiberty toggle and the Logto switches as booleans. */
type SettingsResponse = Partial<Record<keyof Settings, string | null>> & { aniliberty_enabled?: boolean } & Partial<LogtoFlags>;

const DEFAULT_LOGTO_FLAGS: LogtoFlags = {
  logto_enabled: false,
  logto_silent_login: true,
  logto_show_button: true,
  logto_allow_register: true,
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
  aniliberty_api_base: "",
  logto_endpoint: "",
  logto_app_id: "",
};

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

function isHttpsValue(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export default function IntegrationsForm() {
  const t = useTranslations("admin.integrations");
  const [values, setValues] = useState<Values>(EMPTY);
  const [anilibertyEnabled, setAnilibertyEnabled] = useState(true);
  const [logto, setLogto] = useState<LogtoFlags>(DEFAULT_LOGTO_FLAGS);
  const [logtoSecretSet, setLogtoSecretSet] = useState(false);
  const [logtoRedirectUri, setLogtoRedirectUri] = useState("");
  const [logtoSecret, setLogtoSecret] = useState("");
  const [configured, setConfigured] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<ServiceId>("MAL");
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
        const settings: SettingsResponse = data.settings ?? {};
        const { aniliberty_enabled, logto_enabled, logto_silent_login, logto_show_button, logto_allow_register, ...rest } =
          settings;
        setValues({
          ...EMPTY,
          ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v ?? ""])),
        });
        setAnilibertyEnabled(aniliberty_enabled !== false);
        setLogto({
          logto_enabled: logto_enabled ?? DEFAULT_LOGTO_FLAGS.logto_enabled,
          logto_silent_login: logto_silent_login ?? DEFAULT_LOGTO_FLAGS.logto_silent_login,
          logto_show_button: logto_show_button ?? DEFAULT_LOGTO_FLAGS.logto_show_button,
          logto_allow_register: logto_allow_register ?? DEFAULT_LOGTO_FLAGS.logto_allow_register,
        });
        setLogtoSecretSet(data.logtoSecretSet === true);
        setLogtoRedirectUri(data.logtoRedirectUri ?? "");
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
        body: JSON.stringify({
          ...values,
          aniliberty_enabled: anilibertyEnabled,
          ...logto,
          // An empty secret keeps the stored one.
          logto_app_secret: logtoSecret,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("saveFailed"));
      setLogtoSecret("");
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
              onSelectionChange={(key) => setTab(key as ServiceId)}
              variant="underlined"
              color="primary"
              classNames={{
                tabList: "w-full gap-4 border-b border-divider p-0 overflow-x-auto flex-nowrap",
                tab: "h-11 px-1 w-auto shrink-0",
                cursor: "w-full bg-primary",
                tabContent: "text-sm group-data-[selected=true]:text-primary",
              }}
            >
              {SERVICES.map((service) => {
                const isAniliberty = service === "ANILIBERTY";
                const isLogto = service === "LOGTO";
                const isOn = isAniliberty
                  ? anilibertyEnabled
                  : isLogto
                    ? logto.logto_enabled && Boolean(configured.logto)
                    : Boolean(configured[CONFIGURED_KEY[service as OAuthServiceId]]);
                const status = isAniliberty
                  ? isOn
                    ? t("aniliberty.enabled")
                    : t("aniliberty.disabled")
                  : isOn
                    ? t("configured")
                    : t("notConfigured");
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
                          className={`h-2 w-2 shrink-0 rounded-full sm:hidden ${isOn ? "bg-success" : "bg-default-400"}`}
                        />
                        <Chip
                          size="sm"
                          variant="flat"
                          className="hidden sm:inline-flex"
                          color={isOn ? "success" : "default"}
                          startContent={
                            isOn ? (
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
                    {service === "ANILIBERTY" ? (
                      <AnilibertyPanel
                        enabled={anilibertyEnabled}
                        apiBase={values.aniliberty_api_base}
                        onEnabledChange={setAnilibertyEnabled}
                        onChange={set}
                      />
                    ) : service === "LOGTO" ? (
                      <LogtoPanel
                        flags={logto}
                        onFlagChange={(key, value) => setLogto((f) => ({ ...f, [key]: value }))}
                        endpoint={values.logto_endpoint}
                        appId={values.logto_app_id}
                        secret={logtoSecret}
                        secretSet={logtoSecretSet}
                        redirectUri={logtoRedirectUri}
                        onChange={set}
                        onSecretChange={setLogtoSecret}
                      />
                    ) : (
                      <ProviderPanel
                        service={service}
                        values={values}
                        isConfigured={isOn}
                        origin={origin}
                        onChange={set}
                      />
                    )}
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

function LogtoPanel({
  flags,
  onFlagChange,
  endpoint,
  appId,
  secret,
  secretSet,
  redirectUri,
  onChange,
  onSecretChange,
}: {
  flags: LogtoFlags;
  onFlagChange: (key: keyof LogtoFlags, value: boolean) => void;
  endpoint: string;
  appId: string;
  secret: string;
  secretSet: boolean;
  redirectUri: string;
  onChange: (key: keyof Values, value: string) => void;
  onSecretChange: (value: string) => void;
}) {
  const t = useTranslations("admin.integrations.logto");
  const trimmed = endpoint.trim();
  const invalid = trimmed !== "" && !isHttpsValue(trimmed) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(trimmed);

  return (
    <div className="flex flex-col gap-4 pt-2">
      <p className="text-sm text-default-500">{t("note")}</p>
      <p className="text-sm text-default-500">{t("emailTrust")}</p>

      <ol className="ml-5 list-decimal text-sm text-default-500">
        <li>{t("step1")}</li>
        <li>{t("step2")}</li>
      </ol>

      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Link2 size={14} strokeWidth={1.75} aria-hidden="true" />
          {t("redirectUri")}
        </span>
        <div className="min-w-0 max-w-full">
          {redirectUri ? (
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

      <div className="flex flex-col gap-3">
        <Switch isSelected={flags.logto_enabled} onValueChange={(v) => onFlagChange("logto_enabled", v)} size="sm">
          {t("enable")}
        </Switch>
        <Switch isSelected={flags.logto_silent_login} onValueChange={(v) => onFlagChange("logto_silent_login", v)} size="sm">
          {t("silentLogin")}
        </Switch>
        <p className="-mt-2 pl-11 text-xs text-default-500">{t("silentLoginHelp")}</p>
        <Switch isSelected={flags.logto_show_button} onValueChange={(v) => onFlagChange("logto_show_button", v)} size="sm">
          {t("showButton")}
        </Switch>
        <Switch isSelected={flags.logto_allow_register} onValueChange={(v) => onFlagChange("logto_allow_register", v)} size="sm">
          {t("allowRegister")}
        </Switch>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          type="url"
          inputMode="url"
          label={t("endpoint")}
          labelPlacement="outside"
          variant="bordered"
          value={endpoint}
          onValueChange={(v) => onChange("logto_endpoint", v)}
          placeholder="https://your-tenant.logto.app"
          description={t("endpointHelp")}
          isInvalid={invalid}
          errorMessage={invalid ? t("endpointInvalid") : undefined}
          autoComplete="off"
          spellCheck="false"
        />
        <Input
          label={t("appId")}
          labelPlacement="outside"
          variant="bordered"
          value={appId}
          onValueChange={(v) => onChange("logto_app_id", v)}
          autoComplete="off"
          spellCheck="false"
        />
        <Input
          type="password"
          label={t("appSecret")}
          labelPlacement="outside"
          variant="bordered"
          value={secret}
          onValueChange={onSecretChange}
          placeholder={secretSet ? t("secretKept") : undefined}
          description={secretSet ? t("secretKeepHelp") : undefined}
          autoComplete="new-password"
          spellCheck="false"
        />
      </div>
    </div>
  );
}

function AnilibertyPanel({
  enabled,
  apiBase,
  onEnabledChange,
  onChange,
}: {
  enabled: boolean;
  apiBase: string;
  onEnabledChange: (enabled: boolean) => void;
  onChange: (key: keyof Values, value: string) => void;
}) {
  const t = useTranslations("admin.integrations.aniliberty");
  const trimmed = apiBase.trim();
  const invalid = trimmed !== "" && !isHttpsValue(trimmed);

  return (
    <div className="flex flex-col gap-4 pt-2">
      <p className="text-sm text-default-500">{t("note")}</p>

      <Switch isSelected={enabled} onValueChange={onEnabledChange} size="sm">
        {t("enable")}
      </Switch>

      <Input
        label={t("apiBase")}
        labelPlacement="outside"
        variant="bordered"
        type="url"
        inputMode="url"
        value={apiBase}
        onValueChange={(v) => onChange("aniliberty_api_base", v)}
        placeholder="https://aniliberty.top/api/v1"
        description={t("apiBaseHelp")}
        isInvalid={invalid}
        errorMessage={invalid ? t("apiBaseInvalid") : undefined}
        autoComplete="off"
        spellCheck="false"
      />
    </div>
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
