"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { HeroUIProvider, ToastProvider } from "@heroui/react";

// HeroUIProvider renders its children inside a plain <div data-overlay-container>, which breaks the
// body flex column in the root layout (the footer then floats mid-screen on short pages). Its props
// spread onto that div at runtime, so the flex classes go there. Typed as a loose spread because
// HeroUIProvider's prop type does not declare className.
const overlayContainerProps = { className: "flex flex-1 flex-col" };

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <HeroUIProvider
      navigate={router.push}
      useHref={(href: string) => href}
      {...overlayContainerProps}
    >
      <ToastProvider placement="bottom-center" toastOffset={80} />
      {children}
    </HeroUIProvider>
  );
}
