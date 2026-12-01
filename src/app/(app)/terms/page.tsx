import type { Metadata } from "next";
import LegalDocument from "@/components/LegalDocument";

export const metadata: Metadata = { title: "Terms of Service · AniSync" };

export default function TermsPage() {
  return <LegalDocument kind="terms" />;
}
