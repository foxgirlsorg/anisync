import AuthForm from "@/components/AuthForm";
import { prisma } from "@/lib/db";

export default async function RegisterPage() {
  let isFirstUser = false;
  try {
    isFirstUser = (await prisma.user.count()) === 0;
  } catch {
    isFirstUser = false;
  }
  return <AuthForm mode="register" isFirstUser={isFirstUser} />;
}
