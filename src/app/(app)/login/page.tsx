import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/auth";
import { ServiceId, SILENT_TRIED_COOKIE } from "@/lib/constants";
import { shouldTrySilentLogin } from "@/lib/logtoCore";
import { configuredLoginServices, getLogtoConfig, getLogtoSettings } from "@/lib/settings";
import { isMailConfigured } from "@/lib/mail";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;

  // Silent Logto sign-in: only when the browser has not tried it yet and no error or logout is in the URL.
  let silentTried = false;
  let silentEnabled = false;
  let configured = false;
  try {
    const [logto, config] = await Promise.all([getLogtoSettings(), getLogtoConfig()]);
    silentEnabled = logto.silentLogin;
    configured = config !== null;
  } catch {
    configured = false;
  }
  if (configured && silentEnabled) {
    const store = await cookies();
    silentTried = store.get(SILENT_TRIED_COOKIE)?.value === "1";
    const loggedIn = silentTried ? false : (await getCurrentUser()) !== null;
    if (
      shouldTrySilentLogin({
        configured,
        silentEnabled,
        loggedIn,
        triedCookie: silentTried,
        hasError: params.oauth !== undefined || params.silent !== undefined,
        loggedOutParam: params.logout !== undefined,
      })
    ) {
      redirect("/api/auth/logto/silent");
    }
  }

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
