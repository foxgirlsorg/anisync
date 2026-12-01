"use client";

import { useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  addToast,
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  CheckboxGroup,
  Radio,
  RadioGroup,
  Select,
  SelectItem,
  Switch,
} from "@heroui/react";
import {
  ArrowRightLeft,
  Cable,
  CircleDot,
  CircleCheck,
  LayoutDashboard,
  Power,
  RefreshCw,
  Save,
  Star,
  TriangleAlert,
} from "lucide-react";
import { RATING_ROUND_MODES, RatingRoundMode, SERVICE_LABELS, ServiceId } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";

type Destination = {
  service: string;
  enabled: boolean;
  destructive: boolean;
  importAnime: boolean;
  importManga: boolean;
  importStatus: boolean;
  importProgress: boolean;
  importRatings: boolean;
  ratingRoundMode: RatingRoundMode;
  importNotes: boolean;
  importCustomLists: boolean;
  importStartDate: boolean;
  importFinishDate: boolean;
  importRewatches: boolean;
  importPriority: boolean;
};

const FIELD_KEYS = [
  "importAnime",
  "importManga",
  "importStatus",
  "importProgress",
  "importRatings",
  "importNotes",
  "importCustomLists",
  "importStartDate",
  "importFinishDate",
  "importRewatches",
  "importPriority",
] as const;
type FieldKey = (typeof FIELD_KEYS)[number];

/**
 * Toggles AniLiberty cannot carry, either as a destination (anime status and ratings only) or as a
 * source (no progress, dates, notes, manga). The engine forces these off, so they are hidden rather
 * than shown as toggles that do nothing. Their stored values are left alone.
 */
const ANILIBERTY_UNSUPPORTED_KEYS: readonly FieldKey[] = [
  "importManga",
  "importProgress",
  "importNotes",
  "importCustomLists",
  "importStartDate",
  "importFinishDate",
  "importRewatches",
  "importPriority",
];

export default function SyncConfigForm({
  connectedServices,
  sourceService: initialSource,
  autoSyncEnabled: initialAutoSync,
  destinations: initialDestinations,
}: {
  connectedServices: string[];
  sourceService: string | null;
  autoSyncEnabled: boolean;
  destinations: Destination[];
}) {
  const t = useTranslations("sync");
  const router = useRouter();
  const [sourceService, setSourceService] = useState(initialSource);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(initialAutoSync);
  const [destinations, setDestinations] = useState(initialDestinations);
  const [saving, setSaving] = useState(false);

  const dirty =
    JSON.stringify({ sourceService, autoSyncEnabled, destinations }) !==
    JSON.stringify({ sourceService: initialSource, autoSyncEnabled: initialAutoSync, destinations: initialDestinations });

  function updateDest(service: string, patch: Partial<Destination>) {
    setDestinations((ds) => ds.map((d) => (d.service === service ? { ...d, ...patch } : d)));
  }

  function setFields(service: string, visibleKeys: readonly FieldKey[], selected: string[]) {
    const patch: Partial<Record<FieldKey, boolean>> = {};
    for (const key of visibleKeys) patch[key] = selected.includes(key);
    updateDest(service, patch as Partial<Destination>);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/sync-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceService,
          autoSyncEnabled,
          destinations: destinations.map((d) => ({ ...d, enabled: d.service === sourceService ? false : d.enabled })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("fallbackError"));
      addToast({ title: t("saved"), color: "success", variant: "flat" });
      router.refresh();
    } catch (err) {
      addToast({
        title: t("saveFailed"),
        description: (err as Error).message,
        color: "danger",
        variant: "flat",
      });
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <div className="flex flex-col gap-1">
      <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-sm text-default-500">{t("subtitle")}</p>
    </div>
  );

  if (connectedServices.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Card className="border border-dashed border-divider bg-content1 shadow-none">
          <CardBody className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Cable size={26} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="flex max-w-sm flex-col gap-1">
              <h2 className="font-semibold">{t("empty.title")}</h2>
              <p className="text-sm text-default-500">{t("empty.body")}</p>
            </div>
            <Button
              as={NextLink}
              href="/dashboard"
              color="primary"
              startContent={<LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />}
            >
              {t("empty.cta")}
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  const destinationServices = connectedServices.filter((s) => s !== sourceService);

  return (
    <div className="flex flex-col gap-6">
      {header}

      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex items-start gap-3 px-5 pt-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <ArrowRightLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">{t("source.title")}</h2>
            <p className="text-sm text-default-500">{t("source.description")}</p>
          </div>
        </CardHeader>

        <CardBody className="gap-5 px-5 py-4">
          <RadioGroup
            aria-label={t("source.title")}
            value={sourceService ?? ""}
            onValueChange={(value) => setSourceService(value as ServiceId)}
            classNames={{ wrapper: "gap-2" }}
          >
            {connectedServices.map((service) => (
              <Radio
                key={service}
                value={service}
                classNames={{
                  base: "m-0 w-full max-w-full cursor-pointer rounded-medium border border-divider px-4 py-3 transition-colors data-[selected=true]:border-primary data-[selected=true]:bg-primary/10",
                  wrapper: "group-data-[selected=true]:border-primary",
                  label: "text-sm font-medium",
                }}
              >
                {SERVICE_LABELS[service as ServiceId]}
              </Radio>
            ))}
          </RadioGroup>

          {!sourceService && (
            <p className="text-sm text-warning">{t("source.needSource")}</p>
          )}

          <div className="flex items-center justify-between gap-4 rounded-medium bg-default-100 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <RefreshCw size={18} strokeWidth={1.75} className="shrink-0 text-default-500" aria-hidden="true" />
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">{t("source.autoTitle")}</span>
                <span className="text-xs text-default-500">{t("source.autoDescription")}</span>
              </div>
            </div>
            <Switch
              aria-label={t("source.autoTitle")}
              isSelected={autoSyncEnabled}
              onValueChange={setAutoSyncEnabled}
            />
          </div>
        </CardBody>
      </Card>

      {destinationServices.map((service) => {
        const dest = destinations.find((d) => d.service === service);
        if (!dest) return null;
        const name = SERVICE_LABELS[service as ServiceId];
        const hiddenKeys =
          service === "ANILIBERTY" || sourceService === "ANILIBERTY" ? ANILIBERTY_UNSUPPORTED_KEYS : [];
        const visibleKeys = FIELD_KEYS.filter((key) => !hiddenKeys.includes(key));
        // AniLiberty as source: a destructive pass would remove most of the list, so it is locked off.
        const destructiveLocked = sourceService === "ANILIBERTY";
        const aniliberty =
          service === "ANILIBERTY"
            ? t("aniliberty.note")
            : sourceService === "ANILIBERTY"
              ? t("fromAniliberty.note")
              : null;
        return (
          <Card key={service} className="border border-divider bg-content1 shadow-none">
            <CardHeader className="flex items-center gap-3 px-5 pt-5">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-default-100 text-foreground"
              >
                <ProviderIcon service={service as ServiceId} size={22} />
              </span>
              <div className="flex min-w-0 flex-col">
                <h2 className="truncate font-medium">{name}</h2>
                <p className="text-xs text-default-500">{t("destination.role")}</p>
              </div>
            </CardHeader>

            <CardBody className="gap-5 px-5 py-4">
              {aniliberty && <Alert color="primary" variant="flat" title={aniliberty} />}

              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Power size={18} strokeWidth={1.75} className="shrink-0 text-default-500" aria-hidden="true" />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium">{t("destination.enabled")}</span>
                    <span className="text-xs text-default-500">{t("destination.enabledDescription")}</span>
                  </div>
                </div>
                <Switch
                  aria-label={t("destination.enabled")}
                  isSelected={dest.enabled}
                  onValueChange={(value) => updateDest(service, { enabled: value })}
                />
              </div>

              <Alert
                color="danger"
                variant="faded"
                icon={<TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />}
                title={t("destination.destructiveTitle")}
                description={
                  <div className="flex flex-col gap-3">
                    <p>{destructiveLocked ? t("fromAniliberty.noDestructive") : t("destination.destructiveWarning")}</p>
                    <Switch
                      size="sm"
                      color="danger"
                      isDisabled={destructiveLocked}
                      isSelected={dest.destructive && !destructiveLocked}
                      onValueChange={(value) => updateDest(service, { destructive: value })}
                    >
                      {t("destination.destructiveToggle")}
                    </Switch>
                  </div>
                }
              />

              <CheckboxGroup
                label={t("destination.fieldsTitle")}
                value={visibleKeys.filter((key) => dest[key])}
                onValueChange={(selected) => setFields(service, visibleKeys, selected)}
                classNames={{ wrapper: "grid grid-cols-1 gap-2 sm:grid-cols-2", label: "mb-2 text-sm font-medium text-foreground" }}
              >
                {visibleKeys.map((key) => (
                  <Checkbox
                    key={key}
                    value={key}
                    classNames={{
                      base: "m-0 max-w-full rounded-medium border border-divider px-3 py-2 transition-colors data-[selected=true]:border-primary/60",
                      label: "text-sm",
                    }}
                  >
                    {t(`destination.fields.${key}`)}
                  </Checkbox>
                ))}
              </CheckboxGroup>

              {dest.importRatings && (
                <Select
                  label={t("destination.ratingRounding")}
                  labelPlacement="outside"
                  variant="bordered"
                  disallowEmptySelection
                  selectedKeys={[dest.ratingRoundMode]}
                  onSelectionChange={(keys) => {
                    const value = Array.from(keys)[0];
                    if (value) updateDest(service, { ratingRoundMode: value as RatingRoundMode });
                  }}
                  startContent={<Star size={16} strokeWidth={1.75} className="text-default-500" aria-hidden="true" />}
                >
                  {RATING_ROUND_MODES.map((mode) => (
                    <SelectItem key={mode}>{t(`destination.ratingModes.${mode}`)}</SelectItem>
                  ))}
                </Select>
              )}
            </CardBody>
          </Card>
        );
      })}

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 sm:bottom-0">
        <div className="flex items-center justify-between gap-3 rounded-large border border-divider bg-background/90 p-3 shadow-lg backdrop-blur">
          <span
            className={`flex min-w-0 items-center gap-2 text-sm ${dirty ? "text-warning" : "text-default-500"}`}
            role="status"
          >
            {dirty ? (
              <CircleDot size={16} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
            ) : (
              <CircleCheck size={16} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{dirty ? t("unsaved") : t("allSaved")}</span>
          </span>
          <Button
            color="primary"
            className="shrink-0"
            isLoading={saving}
            isDisabled={saving || !sourceService}
            startContent={!saving && <Save size={16} strokeWidth={1.75} aria-hidden="true" />}
            onPress={save}
          >
            {saving ? t("saving") : t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
