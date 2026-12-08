"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  addToast,
  Alert,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  useDisclosure,
} from "@heroui/react";
import { Cable, History, Link2, Plug, RefreshCw, Settings, Unplug } from "lucide-react";
import { SERVICE_LABELS, ServiceId } from "@/lib/constants";
import { ProviderIcon } from "@/components/ProviderIcon";
import AnilibertyConnectModal from "@/components/AnilibertyConnectModal";
import RunStats, { type RunStatsResult } from "@/components/RunStats";
import SyncProgress, { type SyncProgressStatus } from "@/components/SyncProgress";
import { knownOAuthErrorCode, type KnownOAuthErrorCode } from "@/lib/oauthErrors";

type Props = {
  /** Name to greet the user with (nickname, never the full email). */
  name: string;
  /** Sync services the admin has configured, plus any the user is already connected to. */
  services: ServiceId[];
  connections: { service: string; externalUsername: string | null }[];
  sourceService: string | null;
  autoSyncEnabled: boolean;
  callbackNotice: { status: "connected" | "error"; service?: string; code?: string } | null;
  latestRun: {
    id: string;
    status: string;
    startedAt: string;
    errorMessage: string | null;
    results: RunStatsResult[];
  } | null;
};

type NoticeCode = KnownOAuthErrorCode;

// Pin the label colour on every connect button. The global `a { color: inherit }`
// rule in globals.css overrides HeroUI's primary-foreground on <a> buttons only,
// so without this the AniLiberty <button> rendered dark while the links rendered light.
const CONNECT_BUTTON_CLASS = "text-foreground";

export default function DashboardClient({
  name: userName,
  services,
  connections,
  sourceService,
  autoSyncEnabled,
  callbackNotice,
  latestRun,
}: Props) {
  const t = useTranslations("dashboard");
  const tRun = useTranslations("runStats");
  const format = useFormatter();
  const router = useRouter();
  const [disconnecting, setDisconnecting] = useState<ServiceId | null>(null);
  const [syncing, setSyncing] = useState(false);
  // True while the server reports a run in progress; keeps the sync button disabled.
  const [runActive, setRunActive] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<ServiceId | null>(null);
  const confirm = useDisclosure();
  const aniliberty = useDisclosure();

  const connectedByService = new Map(connections.map((c) => [c.service, c]));
  const hasConnections = connections.length > 0;
  const noticeService = callbackNotice
    ? (SERVICE_LABELS[callbackNotice.service as ServiceId] ?? callbackNotice.service ?? "")
    : "";

  const noticeCode: NoticeCode = knownOAuthErrorCode(callbackNotice?.code);
  const noticeReason = t(`notice.reasons.${noticeCode}`);

  function askDisconnect(service: ServiceId) {
    setPendingDisconnect(service);
    confirm.onOpen();
  }

  async function disconnect(onClose: () => void) {
    if (!pendingDisconnect) return;
    const service = pendingDisconnect;
    const name = SERVICE_LABELS[service];
    setDisconnecting(service);
    try {
      const res = await fetch(`/api/connections/${service}`, { method: "DELETE" });
      if (res.status === 409) {
        const data = await res.json().catch(() => null);
        if (data?.error === "lastLoginMethod") {
          addToast({
            title: t("services.disconnectFailed", { service: name }),
            description: t("lastLoginMethod"),
            color: "warning",
            variant: "flat",
          });
          onClose();
          return;
        }
      }
      if (!res.ok) throw new Error();
      addToast({ title: t("services.disconnected", { service: name }), color: "success", variant: "flat" });
      onClose();
      router.refresh();
    } catch {
      addToast({ title: t("services.disconnectFailed", { service: name }), color: "danger", variant: "flat" });
    } finally {
      setDisconnecting(null);
    }
  }

  // A run that was started before this page loaded (another tab, the scheduler, or a refresh) keeps its panel.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/sync/progress", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ progress: { status: string } | null }>) : null))
      .then((data) => {
        if (cancelled || data?.progress?.status !== "running") return;
        setRunActive(true);
        setShowProgress(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function handleProgressStatus(status: SyncProgressStatus) {
    setRunActive(status === "running");
    if (status === "finished" || status === "failed") router.refresh();
  }

  // The POST returns as soon as the run has started; the panel follows its progress from there.
  async function runSyncNow() {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync/run", { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
      if (res.status === 409 && data?.code === "SYNC_ALREADY_RUNNING") {
        setRunActive(true);
        setShowProgress(true);
        return;
      }
      if (!res.ok) throw new Error(data?.error || t("sync.failedFallback"));
      setRunActive(true);
      setShowProgress(true);
    } catch (err) {
      addToast({
        title: t("sync.failedTitle"),
        description: (err as Error).message,
        color: "danger",
        variant: "flat",
      });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("welcome", { name: userName || t("anonymous") })}</h1>
        <p className="text-sm text-default-500">{t("subtitle")}</p>
      </div>

      {callbackNotice && (
        <Alert
          color={callbackNotice.status === "connected" ? "success" : "danger"}
          variant="flat"
          isClosable
          closeButtonProps={{ "aria-label": t("notice.dismiss") }}
          onClose={() => router.replace("/dashboard")}
          title={
            callbackNotice.status === "connected"
              ? t("notice.connected", { service: noticeService })
              : t("notice.error", { service: noticeService, message: noticeReason })
          }
        />
      )}

      <section aria-labelledby="accounts-heading" className="flex flex-col gap-3">
        <h2 id="accounts-heading" className="text-sm font-medium text-default-500">
          {t("services.title")}
        </h2>

        {!hasConnections && services.length > 0 && (
          <Card className="border border-dashed border-divider bg-content1 shadow-none">
            <CardBody className="flex flex-col items-center gap-3 px-6 py-8 text-center sm:flex-row sm:text-left">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Cable size={22} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="flex flex-1 flex-col gap-1">
                <p className="font-medium">{t("empty.title")}</p>
                <p className="text-sm text-default-500">{t("empty.body")}</p>
              </div>
            </CardBody>
          </Card>
        )}

        <div className="flex flex-wrap gap-4">
          {services.map((service) => {
            const conn = connectedByService.get(service);
            const isSource = sourceService === service;
            const name = SERVICE_LABELS[service];
            return (
              <Card
                key={service}
                className="min-w-[14rem] max-w-sm flex-1 basis-0 border border-divider bg-content1 shadow-none"
              >
                <CardHeader className="flex items-start justify-between gap-3 px-5 pt-5">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-lg bg-default-100 text-foreground"
                    >
                      <ProviderIcon service={service} size={22} />
                    </span>
                    <span className="font-medium">{name}</span>
                  </div>
                  {isSource && (
                    <Chip size="sm" variant="flat" color="primary">
                      {t("services.source")}
                    </Chip>
                  )}
                </CardHeader>

                <CardBody className="gap-3 px-5 py-4">
                  {conn ? (
                    <Chip size="sm" variant="dot" color="success" className="max-w-full">
                      <span className="truncate">{t("services.connectedAs", { username: conn.externalUsername ?? "" })}</span>
                    </Chip>
                  ) : (
                    <Chip size="sm" variant="flat" color="default">
                      {t("services.notConnected")}
                    </Chip>
                  )}
                </CardBody>

                <CardFooter className="px-5 pb-5 pt-0">
                  {conn ? (
                    <Button
                      color="danger"
                      variant="flat"
                      fullWidth
                      startContent={<Unplug size={16} strokeWidth={1.75} aria-hidden="true" />}
                      isDisabled={disconnecting === service}
                      onPress={() => askDisconnect(service)}
                    >
                      {t("services.disconnect")}
                    </Button>
                  ) : service === "ANILIBERTY" ? (
                    // AniLiberty has no OAuth: connecting uses a one-time code in a modal.
                    <Button
                      color="primary"
                      fullWidth
                      className={CONNECT_BUTTON_CLASS}
                      startContent={<Plug size={16} strokeWidth={1.75} aria-hidden="true" />}
                      onPress={aniliberty.onOpen}
                    >
                      {t("services.connect")}
                    </Button>
                  ) : (
                    <Button
                      as="a"
                      href={`/api/connections/${service}/authorize`}
                      color="primary"
                      fullWidth
                      className={CONNECT_BUTTON_CLASS}
                      startContent={<Plug size={16} strokeWidth={1.75} aria-hidden="true" />}
                    >
                      {t("services.connect")}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="sync-heading">
        <Card className="border border-divider bg-content1 shadow-none">
          <CardBody className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <h2 id="sync-heading" className="font-medium">
                  {t("sync.title")}
                </h2>
                <p className="text-sm text-default-500">
                  {t("sync.autoStatus", { status: autoSyncEnabled ? t("sync.on") : t("sync.off") })}
                </p>
                {!sourceService && <p className="text-sm text-default-500">{t("sync.needSource")}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {sourceService ? (
                <Button
                  color="primary"
                  className={CONNECT_BUTTON_CLASS}
                  startContent={!syncing && <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />}
                  isLoading={syncing}
                  isDisabled={syncing || runActive}
                  onPress={runSyncNow}
                >
                  {syncing || runActive ? t("sync.running") : t("sync.run")}
                </Button>
              ) : (
                <Button
                  as={NextLink}
                  href="/dashboard/sync"
                  color="primary"
                  className={CONNECT_BUTTON_CLASS}
                  startContent={<Settings size={16} strokeWidth={1.75} aria-hidden="true" />}
                >
                  {t("sync.openSettings")}
                </Button>
              )}
              {sourceService && (
                <Button
                  as={NextLink}
                  href="/dashboard/sync"
                  variant="flat"
                  startContent={<Settings size={16} strokeWidth={1.75} aria-hidden="true" />}
                >
                  {t("sync.openSettings")}
                </Button>
              )}
              <Button
                as={NextLink}
                href="/dashboard/history"
                variant="flat"
                startContent={<History size={16} strokeWidth={1.75} aria-hidden="true" />}
              >
                {t("sync.viewHistory")}
              </Button>
            </div>
          </CardBody>
        </Card>
      </section>

      {showProgress && <SyncProgress onStatusChange={handleProgressStatus} />}

      {latestRun && (
        <section aria-labelledby="latest-run-heading">
          <Card className="border border-divider bg-content1 shadow-none">
            <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
              <h2 id="latest-run-heading" className="font-medium">
                {tRun("latestTitle")}
              </h2>
              <time dateTime={latestRun.startedAt} className="text-xs text-default-500">
                {format.dateTime(new Date(latestRun.startedAt), { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </CardHeader>
            <CardBody className="gap-4 px-5 pb-5 pt-4">
              {latestRun.errorMessage && (
                <Alert color="danger" variant="faded" title={tRun("errorTitle")} description={latestRun.errorMessage} />
              )}
              <RunStats results={latestRun.results} />
            </CardBody>
          </Card>
        </section>
      )}

      <AnilibertyConnectModal isOpen={aniliberty.isOpen} onOpenChange={aniliberty.onOpenChange} />

      <Modal isOpen={confirm.isOpen} onOpenChange={confirm.onOpenChange} placement="center" backdrop="blur">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex items-center gap-2">
                <Link2 size={18} strokeWidth={1.75} className="text-danger" aria-hidden="true" />
                {pendingDisconnect
                  ? t("services.disconnectTitle", { service: SERVICE_LABELS[pendingDisconnect] })
                  : null}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">{t("services.disconnectBody")}</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose} isDisabled={disconnecting !== null}>
                  {t("services.cancel")}
                </Button>
                <Button
                  color="danger"
                  isLoading={disconnecting !== null}
                  onPress={() => void disconnect(onClose)}
                >
                  {t("services.confirmDisconnect")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
