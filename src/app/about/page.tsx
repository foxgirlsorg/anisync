import { getTranslations } from "next-intl/server";

export default async function AboutPage() {
  const t = await getTranslations("about");

  // Plain surface instead of HeroUI Card: its client-only context cannot run in a server component.
  return (
    <section className="rounded-large bg-content1 p-6 shadow-small">
      <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
    </section>
  );
}
