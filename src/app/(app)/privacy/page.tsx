import type { Metadata } from "next";
import LegalDocument from "@/components/LegalDocument";

export const metadata: Metadata = { title: "Privacy Policy · AniSync" };

export default function PrivacyPage() {
  return <LegalDocument kind="privacy" />;
}
