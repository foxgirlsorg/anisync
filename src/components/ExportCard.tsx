"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { addToast, Button, Card, CardBody, CardHeader } from "@heroui/react";
import { Download } from "lucide-react";
import { SERVICE_LABELS, type SyncServiceId } from "@/lib/constants";
import { EXPORT_FORMATS, EXPORT_KINDS, type ExportFormat, type ExportKind } from "@/lib/export/types";

type Props = {
  /** Connected services that hold lists. Only these get export buttons. */
  services: SyncServiceId[];
};

function filenameFromDisposition(header: string | null): string | null {
  const match = header?.match(/filename="([^"]+)"/);
  return match ? match[1] : null;
}

export default function ExportCard({ services }: Props) {
  const t = useTranslations("export");
  const [busy, setBusy] = useState<string | null>(null);

  async function download(service: SyncServiceId, kind: ExportKind, format: ExportFormat) {
    const key = `${service}:${kind}:${format}`;
    setBusy(key);
    try {
      const res = await fetch(`/api/export/${service}?kind=${kind}&format=${format}`);
      if (!res.ok) {
        const message = res.status === 429 ? t("rateLimited") : res.status === 404 ? t("notConnected") : t("failed");
        addToast({ title: message, color: "danger", variant: "flat" });
        return;
      }
      const blob = await res.blob();
      const filename =
        filenameFromDisposition(res.headers.get("Content-Disposition")) ??
        `anisync-${service.toLowerCase()}-${kind}.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      addToast({ title: t("failed"), color: "danger", variant: "flat" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="export-heading">
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <h2 id="export-heading" className="flex items-center gap-2 font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {t("title")}
          </h2>
          <p className="text-sm text-default-500">{t("description")}</p>
        </CardHeader>
        <CardBody className="gap-4 px-5 pb-5 pt-4">
          {services.length === 0 ? (
            <p className="text-sm text-default-500">{t("noServices")}</p>
          ) : (
            <>
              {services.map((service) => (
                <ServiceRow key={service} label={SERVICE_LABELS[service]} headingId={`export-${service}`}>
                  {EXPORT_KINDS.map((kind) => (
                    <div key={kind} className="flex flex-wrap items-center gap-2">
                      <span className="min-w-16 text-sm text-default-600">{t(kind)}</span>
                      {EXPORT_FORMATS.map((format) => {
                        const key = `${service}:${kind}:${format}`;
                        return (
                          <Button
                            key={format}
                            variant="flat"
                            color="primary"
                            size="md"
                            className="min-h-11 min-w-20"
                            aria-label={t("buttonLabel", {
                              kind: t(kind).toLowerCase(),
                              service: SERVICE_LABELS[service],
                              format: t(format),
                            })}
                            isLoading={busy === key}
                            isDisabled={busy !== null}
                            onPress={() => download(service, kind, format)}
                          >
                            {t(format)}
                          </Button>
                        );
                      })}
                    </div>
                  ))}
                </ServiceRow>
              ))}
              <p className="text-xs text-default-500">{t("xmlHint")}</p>
            </>
          )}
        </CardBody>
      </Card>
    </section>
  );
}

function ServiceRow({ label, headingId, children }: { label: string; headingId: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-2 border-t border-divider pt-4 first:border-t-0 first:pt-0">
      <h3 id={headingId} className="text-sm font-medium">
        {label}
      </h3>
      {children}
    </div>
  );
}
