"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { addToast, Button, Link, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@heroui/react";
import { AlertTriangle, Check, Copy } from "lucide-react";

const START_URL = "/api/connections/ANILIBERTY/otp/start";
const POLL_URL = "/api/connections/ANILIBERTY/otp/poll";
const POLL_INTERVAL_MS = 3_000;
/** Used only if the server sends no expiry time. Matches the server's cap. */
const FALLBACK_TTL_MS = 600_000;

type Step = "starting" | "waiting" | "error";
type ErrorCode = "alreadyLinked" | "expired" | "notEnabled" | "generic";

const ERROR_CODES: readonly ErrorCode[] = ["alreadyLinked", "expired", "notEnabled", "generic"];

/** Unknown or missing server codes are shown as generic, never as raw text. */
function toErrorCode(raw: unknown): ErrorCode {
  return ERROR_CODES.includes(raw as ErrorCode) ? (raw as ErrorCode) : "generic";
}

function formatRemaining(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

type StartResponse = { code?: string; expiresAt?: string | null; linkUrl?: string; error?: string };
type PollResponse = { status?: "pending" | "ok" | "error"; code?: string };

type Props = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Device-code (OTP) link for AniLiberty. Opening the modal requests a one-time code straight away,
 * the user enters it on aniliberty.top, and this modal polls until the server reports the account linked.
 * No password or token is ever handled here.
 */
export default function AnilibertyConnectModal({ isOpen, onOpenChange }: Props) {
  const t = useTranslations("dashboard");
  const router = useRouter();
  // The code request starts as soon as the modal opens, so the modal begins in the "starting" step.
  const [step, setStep] = useState<Step>("starting");
  /** Bumped by Retry to re-run the code request effect. */
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);

  const waiting = step === "waiting";

  function reset() {
    setStep("starting");
    setCode("");
    setLinkUrl("");
    setDeadline(0);
    setErrorCode(null);
    setCopied(false);
  }

  function handleOpenChange(open: boolean) {
    if (!open) reset();
    onOpenChange(open);
  }

  function retry() {
    setStep("starting");
    setErrorCode(null);
    setCopied(false);
    setAttempt((n) => n + 1);
  }

  // Requests a code each time the modal opens (and on Retry). Cleanup aborts the request if the modal
  // closes or a new attempt starts, so a late response can never update a closed or restarted modal.
  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function requestCode() {
      try {
        const res = await fetch(START_URL, { method: "POST", signal });
        const data = (await res.json().catch(() => null)) as StartResponse | null;
        if (signal.aborted) return;
        if (!res.ok || !data?.code) {
          setErrorCode(toErrorCode(data?.error));
          setStep("error");
          return;
        }
        const current = Date.now();
        const expires = data.expiresAt ? Date.parse(data.expiresAt) : Number.NaN;
        setCode(data.code);
        setLinkUrl(data.linkUrl ?? "");
        setNow(current);
        setDeadline(Number.isFinite(expires) ? expires : current + FALLBACK_TTL_MS);
        setStep("waiting");
      } catch {
        if (signal.aborted) return;
        setErrorCode("generic");
        setStep("error");
      }
    }

    void requestCode();
    return () => controller.abort();
  }, [isOpen, attempt]);

  // Runs on every poll tick. Reads the latest props without re-creating the interval.
  const pollTick = useEffectEvent(async (signal: AbortSignal) => {
    try {
      const res = await fetch(POLL_URL, { method: "POST", signal });
      const data = (await res.json().catch(() => null)) as PollResponse | null;
      if (signal.aborted) return;
      if (data?.status === "ok") {
        handleOpenChange(false);
        router.refresh();
        addToast({ title: t("aniliberty.connectedToast"), color: "success", variant: "flat" });
        return;
      }
      if (data?.status === "error") {
        setErrorCode(toErrorCode(data.code));
        setStep("error");
        return;
      }
      if (!res.ok) {
        setErrorCode("generic");
        setStep("error");
      }
      // "pending" keeps waiting.
    } catch {
      if (signal.aborted) return;
      setErrorCode("generic");
      setStep("error");
    }
  });

  // Poll every few seconds while waiting. Cleanup stops it on close, unmount, error or expiry.
  useEffect(() => {
    if (!isOpen || !waiting) return;
    const controller = new AbortController();
    let inFlight = false;
    const id = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void pollTick(controller.signal).finally(() => {
        inFlight = false;
      });
    }, POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, [isOpen, waiting]);

  // Countdown. Reaching zero moves to the expired error.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        setErrorCode("expired");
        setStep("error");
      }
    }, 1_000);
    return () => clearInterval(id);
  }, [waiting, deadline]);

  // Focus the code when it appears so screen readers and keyboards land on it.
  useEffect(() => {
    if (waiting) codeRef.current?.focus();
  }, [waiting]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      addToast({ title: t("aniliberty.copyFailed"), color: "danger", variant: "flat" });
    }
  }

  const secondsLeft = Math.max(0, Math.ceil((deadline - now) / 1_000));

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      placement="center"
      backdrop="blur"
      size="md"
      scrollBehavior="inside"
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="text-lg">
              {step === "waiting" ? t("aniliberty.codeTitle") : t("aniliberty.title")}
            </ModalHeader>

            <ModalBody className="gap-4">
              {step === "starting" && (
                <div className="flex justify-center py-6">
                  <Spinner label={t("aniliberty.starting")} />
                </div>
              )}

              {step === "waiting" && (
                <>
                  <p className="text-sm text-default-500">{t("aniliberty.codeHelp")}</p>

                  <div className="flex flex-col items-center gap-3 rounded-large bg-default-100 px-4 py-5">
                    <span className="text-xs font-medium uppercase tracking-wide text-default-500">
                      {t("aniliberty.codeLabel")}
                    </span>
                    <code
                      ref={codeRef}
                      tabIndex={-1}
                      className="max-w-full break-all rounded-medium font-mono text-3xl font-semibold tracking-[0.2em] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-4xl"
                    >
                      {code}
                    </code>
                    <Button
                      size="sm"
                      variant="flat"
                      onPress={copyCode}
                      startContent={
                        copied ? (
                          <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                        )
                      }
                    >
                      {copied ? t("aniliberty.copied") : t("aniliberty.copy")}
                    </Button>
                  </div>

                  <div className="flex flex-col gap-2 text-sm">
                    <p className="text-default-500" aria-hidden="true">
                      {t("aniliberty.expiresIn", { time: formatRemaining(secondsLeft) })}
                    </p>
                    <Link
                      href={linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      isExternal
                      showAnchorIcon
                      size="sm"
                      className="w-fit"
                    >
                      {t("aniliberty.openSite")}
                      <span className="sr-only"> {t("aniliberty.newTab")}</span>
                    </Link>
                  </div>

                  <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-default-500">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none"
                    />
                    {t("aniliberty.waiting")}
                  </p>
                </>
              )}

              {step === "error" && errorCode && (
                <div role="alert" className="flex gap-3 rounded-large bg-danger/10 p-4 text-sm text-danger">
                  <AlertTriangle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{t(`aniliberty.errors.${errorCode}`)}</p>
                </div>
              )}
            </ModalBody>

            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {(step === "starting" || step === "waiting") && (
                <Button variant="light" onPress={onClose} fullWidth className="sm:w-auto">
                  {t("aniliberty.cancel")}
                </Button>
              )}

              {step === "error" && (
                <>
                  <Button variant="light" onPress={onClose} fullWidth className="sm:w-auto">
                    {t("aniliberty.close")}
                  </Button>
                  {errorCode !== "alreadyLinked" && errorCode !== "notEnabled" && (
                    <Button color="primary" autoFocus onPress={retry} fullWidth className="sm:w-auto">
                      {errorCode === "expired" ? t("aniliberty.getNewCode") : t("aniliberty.tryAgain")}
                    </Button>
                  )}
                </>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
