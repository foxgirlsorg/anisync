import AuthForm from "@/components/AuthForm";
import { ServiceId } from "@/lib/constants";
import { configuredServices } from "@/lib/settings";

export default async function LoginPage() {
  let providers: ServiceId[] = [];
  try {
    providers = await configuredServices();
  } catch {
    providers = [];
  }
  return <AuthForm mode="login" providers={providers} />;
}
