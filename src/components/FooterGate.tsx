"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

// Logged-out auth screens render without the app footer.
const AUTH_PATH = /^(?:\/[a-z]{2}(?:-[A-Za-z]+)?)?\/(login|signup|register|forgot-password|reset-password)(?:\/|$)/;

export default function FooterGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (AUTH_PATH.test(pathname)) return null;
  return <>{children}</>;
}
