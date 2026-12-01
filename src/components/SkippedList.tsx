"use client";

import { useTranslations } from "next-intl";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ScrollShadow,
  useDisclosure,
} from "@heroui/react";
import { TriangleAlert } from "lucide-react";

export type SkippedEntry = { malId?: number; title?: string; reason: string; externalRef?: string };

export default function SkippedList({ entries, service }: { entries: SkippedEntry[]; service: string }) {
  const t = useTranslations("history");
  const disclosure = useDisclosure();

  return (
    <>
      <Button
        size="sm"
        variant="flat"
        color="warning"
        startContent={<TriangleAlert size={14} strokeWidth={1.75} aria-hidden="true" />}
        onPress={disclosure.onOpen}
      >
        {t("skippedButton", { count: entries.length })}
      </Button>

      <Modal
        isOpen={disclosure.isOpen}
        onOpenChange={disclosure.onOpenChange}
        placement="center"
        backdrop="blur"
        scrollBehavior="inside"
        size="lg"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1">
                <span className="text-base font-semibold">{t("skippedTitle", { service })}</span>
                <span className="text-sm font-normal text-default-500">{t("skippedDescription")}</span>
              </ModalHeader>
              <ModalBody>
                <ScrollShadow className="max-h-[55vh] pr-1">
                  <ul className="flex flex-col gap-2">
                    {entries.map((entry, index) => (
                      <li
                        key={`${entry.malId ?? entry.externalRef ?? "entry"}-${index}`}
                        className="rounded-medium border border-divider bg-default-100 px-3 py-2"
                      >
                        <p className="text-sm font-medium break-words">{entry.title ?? entry.externalRef ?? ""}</p>
                        <p className="text-xs text-default-500 break-words">{entry.reason}</p>
                      </li>
                    ))}
                  </ul>
                </ScrollShadow>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t("close")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
