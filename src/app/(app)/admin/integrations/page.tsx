import { getTranslations } from "next-intl/server";
import IntegrationsForm from "@/components/IntegrationsForm";

export default async function AdminIntegrationsPage() {
  const t = await getTranslations("admin.integrations");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-default-500">{t("description")}</p>
      </div>
      <IntegrationsForm />
    </div>
  );
}
