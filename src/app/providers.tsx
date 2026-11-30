"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { HeroUIProvider, ToastProvider } from "@heroui/react";

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <HeroUIProvider
      navigate={router.push}
      useHref={(href: string) => href}
    >
      <ToastProvider placement="bottom-center" toastOffset={80} />
      {children}
    </HeroUIProvider>
  );
}
