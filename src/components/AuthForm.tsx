"use client";

import { Suspense, useState } from "react";
import NextLink from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Divider, Form, Input, Link } from "@heroui/react";
import { Eye, EyeOff, Lock, LogIn, Mail, UserPlus } from "lucide-react";
import { SERVICE_INITIALS, SERVICE_LABELS, ServiceId } from "@/lib/constants";

const MIN_PASSWORD_LENGTH = 8;

const OAUTH_ERROR_CODES = ["alreadyLinked", "stateInvalid", "denied", "notConfigured", "generic"] as const;

function ResetSuccessNotice() {
  const t = useTranslations("auth");
  const searchParams = useSearchParams();
  if (searchParams.get("reset") !== "success") return null;
  return <Alert color="success" variant="flat" title={t("reset.success")} />;
}

function OAuthErrorNotice() {
  const t = useTranslations("auth");
  const searchParams = useSearchParams();
  if (searchParams.get("oauth") !== "error") return null;
  const code = searchParams.get("code") ?? "";
  const key = OAUTH_ERROR_CODES.includes(code as (typeof OAUTH_ERROR_CODES)[number]) ? code : "generic";
  return <Alert color="danger" variant="flat" title={t(`oauthError.${key}`)} />;
}

export default function AuthForm({
  mode,
  isFirstUser = false,
  providers = [],
  passwordResetEnabled = false,
}: {
  mode: "login" | "register";
  isFirstUser?: boolean;
  providers?: ServiceId[];
  /** Whether mail is configured, so "Forgot password?" can actually deliver a link. */
  passwordResetEnabled?: boolean;
}) {
  const t = useTranslations("auth");
  const router = useRouter();
  const isRegister = mode === "register";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordsMismatch = isRegister && confirmPassword.length > 0 && password !== confirmPassword;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setConfirmTouched(true);
    if (isRegister && password !== confirmPassword) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.status === 429) throw new Error(t("rateLimited"));
      if (!res.ok) throw new Error(data.error || t("genericError"));
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setServerError((err as Error).message);
      setLoading(false);
    }
  }

  const Icon = isRegister ? UserPlus : LogIn;

  return (
    <div className="flex justify-center pt-4 sm:pt-10">
      <Card className="w-full max-w-sm border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-3 px-6 pt-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">{t(`${mode}.title`)}</h1>
            <p className="text-sm text-default-500">
              {isRegister && !isFirstUser ? t("register.subtitleNeutral") : t(`${mode}.subtitle`)}
            </p>
          </div>
        </CardHeader>

        <CardBody className="gap-4 px-6 py-6">
          <Suspense fallback={null}>
            <OAuthErrorNotice />
            <ResetSuccessNotice />
          </Suspense>

          {serverError && (
            <Alert color="danger" variant="flat" title={serverError} />
          )}

          <Form
            validationBehavior="native"
            onSubmit={onSubmit}
            className="flex w-full flex-col gap-4"
          >
            <Input
              type="email"
              name="email"
              label={t("email")}
              labelPlacement="outside"
              placeholder={t("emailPlaceholder")}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck="false"
              variant="bordered"
              isRequired
              value={email}
              onValueChange={setEmail}
              startContent={<Mail size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
            />

            <Input
              name="password"
              label={t("password")}
              labelPlacement="outside"
              placeholder={t("passwordPlaceholder")}
              type={showPassword ? "text" : "password"}
              autoComplete={isRegister ? "new-password" : "current-password"}
              variant="bordered"
              isRequired
              minLength={MIN_PASSWORD_LENGTH}
              description={isRegister ? t("passwordHint", { min: MIN_PASSWORD_LENGTH }) : undefined}
              value={password}
              onValueChange={setPassword}
              startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
              endContent={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                  aria-pressed={showPassword}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-default-500 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                </button>
              }
            />

            {!isRegister && passwordResetEnabled && (
              <Link as={NextLink} href="/forgot-password" size="sm" color="primary" className="-mt-2 self-end">
                {t("login.forgotPassword")}
              </Link>
            )}

            {isRegister && (
              <Input
                name="confirmPassword"
                label={t("confirmPassword")}
                labelPlacement="outside"
                placeholder={t("passwordPlaceholder")}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                variant="bordered"
                isRequired
                minLength={MIN_PASSWORD_LENGTH}
                value={confirmPassword}
                onValueChange={setConfirmPassword}
                onBlur={() => setConfirmTouched(true)}
                isInvalid={confirmTouched && passwordsMismatch}
                errorMessage={passwordsMismatch ? t("passwordsMismatch") : undefined}
                startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
              />
            )}

            <Button
              type="submit"
              color="primary"
              fullWidth
              size="lg"
              className="mt-1 font-medium"
              isLoading={loading}
              isDisabled={loading}
            >
              {loading ? t("submitting") : t(`${mode}.submit`)}
            </Button>
          </Form>

          {providers.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 text-xs text-default-500">
                <Divider className="flex-1" />
                <span>{t("orContinueWith")}</span>
                <Divider className="flex-1" />
              </div>
              <div className="flex flex-col gap-2">
                {providers.map((service) => (
                  <Button
                    key={service}
                    as="a"
                    href={`/api/connections/${service}/authorize?intent=${isRegister ? "register" : "login"}`}
                    variant="bordered"
                    fullWidth
                    size="lg"
                    className="font-medium"
                    startContent={
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-default-100 text-sm font-semibold text-foreground"
                      >
                        {SERVICE_INITIALS[service]}
                      </span>
                    }
                  >
                    {t("continueWith", { service: SERVICE_LABELS[service] })}
                  </Button>
                ))}
              </div>
              {isRegister && <p className="text-center text-xs text-default-500">{t("register.providerHint")}</p>}
            </div>
          )}
        </CardBody>

        <CardFooter className="justify-center gap-1 border-t border-divider px-6 py-4 text-sm text-default-500">
          <span>{t(`${mode}.footerPrompt`)}</span>
          <Link as={NextLink} href={isRegister ? "/login" : "/register"} size="sm" color="primary" className="font-medium">
            {t(`${mode}.footerLink`)}
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
