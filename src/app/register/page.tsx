import AuthForm from "@/components/AuthForm";
import { prisma } from "@/lib/db";
import { ServiceId } from "@/lib/constants";
import { configuredLoginServices } from "@/lib/settings";

export default async function RegisterPage() {
  let isFirstUser = false;
  try {
    isFirstUser = (await prisma.user.count()) === 0;
  } catch {
    isFirstUser = false;
  }
  let providers: ServiceId[] = [];
  try {
    providers = await configuredLoginServices({ forRegister: true });
  } catch {
    providers = [];
  }
  return <AuthForm mode="register" isFirstUser={isFirstUser} providers={providers} />;
}
