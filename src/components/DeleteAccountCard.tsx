"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  addToast,
  Button,
  Card,
  CardBody,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  useDisclosure,
} from "@heroui/react";
import { Lock, Trash2 } from "lucide-react";

export default function DeleteAccountCard({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("account.delete");
  const router = useRouter();
  const dialog = useDisclosure();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function onOpenChange(open: boolean) {
    if (busy) return;
    if (!open) {
      setPassword("");
      setError(null);
    }
    dialog.onOpenChange();
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hasPassword ? { password } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.error === "wrongPassword" ? t("wrongPassword") : data.error === "lastAdmin" ? t("lastAdmin") : t("failed"),
        );
        return;
      }
      addToast({ title: t("done"), color: "success", variant: "flat" });
      router.push("/");
      router.refresh();
    } catch {
      setError(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="delete-account-heading">
      <Card className="border border-danger/30 bg-content1 shadow-none">
        <CardBody className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 id="delete-account-heading" className="font-medium">
              {t("title")}
            </h2>
            <p className="text-sm text-default-500">{t("description")}</p>
          </div>
          <Button
            color="danger"
            variant="flat"
            className="sm:shrink-0"
            startContent={<Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />}
            onPress={dialog.onOpen}
          >
            {t("button")}
          </Button>
        </CardBody>
      </Card>

      <Modal isOpen={dialog.isOpen} onOpenChange={onOpenChange} placement="center" backdrop="blur">
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex items-center gap-2">
                <Trash2 size={18} strokeWidth={1.75} className="text-danger" aria-hidden="true" />
                {t("dialogTitle")}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">{t("dialogBody")}</p>
                {hasPassword && (
                  <Input
                    type="password"
                    label={t("password")}
                    labelPlacement="outside"
                    variant="bordered"
                    autoComplete="current-password"
                    value={password}
                    onValueChange={(v) => {
                      setPassword(v);
                      setError(null);
                    }}
                    isInvalid={!!error}
                    errorMessage={error ?? undefined}
                    isDisabled={busy}
                    startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
                  />
                )}
                {!hasPassword && error && <p className="text-sm text-danger">{error}</p>}
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={dialog.onClose} isDisabled={busy}>
                  {t("cancel")}
                </Button>
                <Button
                  color="danger"
                  isLoading={busy}
                  isDisabled={busy || (hasPassword && password.length === 0)}
                  onPress={() => void confirm()}
                >
                  {t("confirm")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </section>
  );
}
