"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from "@heroui/react";
import { Languages } from "lucide-react";
import { localeLabels, locales, type Locale } from "@/i18n/config";

export default function LanguageSwitch() {
  const current = useLocale() as Locale;
  const t = useTranslations("common");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function change(next: Locale) {
    if (next === current || pending) return;
    setPending(true);
    try {
      const res = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      });
      if (res.ok) router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Dropdown>
      <DropdownTrigger>
        <Button
          size="sm"
          variant="light"
          isLoading={pending}
          aria-label={t("language")}
          className="h-8 min-h-11 min-w-11 gap-1.5 px-3 text-sm font-medium sm:min-h-8 sm:min-w-0"
          startContent={<Languages size={16} strokeWidth={1.75} aria-hidden="true" />}
        >
          <span className="hidden sm:inline">{localeLabels[current]}</span>
        </Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t("language")}
        selectionMode="single"
        selectedKeys={new Set([current])}
        disallowEmptySelection
        onAction={(key) => change(String(key) as Locale)}
      >
        {locales.map((l) => (
          <DropdownItem key={l}>{localeLabels[l]}</DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}
