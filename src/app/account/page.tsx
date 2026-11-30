import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import AccountForm from "@/components/AccountForm";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AccountForm
      displayName={user.displayName}
      email={user.email}
      hasPassword={user.passwordHash !== null}
    />
  );
}
