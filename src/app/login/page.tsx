import AuthForm from "@/components/AuthForm";
import { ServiceId } from "@/lib/constants";
import { configuredLoginServices } from "@/lib/settings";
import { isMailConfigured } from "@/lib/mail";

export default async function LoginPage() {
  let providers: ServiceId[] = [];
  try {
    providers = await configuredLoginServices();
  } catch {
    providers = [];
  }
  let passwordResetEnabled = false;
  try {
    passwordResetEnabled = await isMailConfigured();
  } catch {
    passwordResetEnabled = false;
  }
  return <AuthForm mode="login" providers={providers} passwordResetEnabled={passwordResetEnabled} />;
}
