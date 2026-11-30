import ForgotPasswordForm from "@/components/ForgotPasswordForm";
import { isMailConfigured } from "@/lib/mail";

export default async function ForgotPasswordPage() {
  let enabled = false;
  try {
    enabled = await isMailConfigured();
  } catch {
    enabled = false;
  }
  return <ForgotPasswordForm enabled={enabled} />;
}
