import { getTranslations } from "next-intl/server";
import LocaleSettings from "@/components/LocaleSettings";
import SmtpForm from "@/components/SmtpForm";
import EmailTemplatesForm from "@/components/EmailTemplatesForm";

export default async function AdminSettingsPage() {
  const t = await getTranslations("admin.settings");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-default-500">{t("description")}</p>
      </div>
      <LocaleSettings />
      <SmtpForm />
      <EmailTemplatesForm />
    </div>
  );
}
