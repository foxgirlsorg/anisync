"use client";

import { Suspense, useState } from "react";
import NextLink from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert, Button, Divider, Form, Input, Link } from "@heroui/react";
import { Eye, EyeOff, Lock, Mail, RefreshCw } from "lucide-react";
import { SERVICE_LABELS, ServiceId } from "@/lib/constants";
import { knownOAuthErrorCode } from "@/lib/oauthErrors";
import { ProviderIcon } from "@/components/ProviderIcon";

const MIN_PASSWORD_LENGTH = 8;

// replace public/login/background.svg with your own art (any filename works if you update this path)
const PANEL_BACKGROUND_IMAGE = "/login/background.svg";

const PANEL_SERVICES: ServiceId[] = ["MAL", "ANILIST", "SHIKIMORI"];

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
  return <Alert color="danger" variant="flat" title={t(`oauthError.${knownOAuthErrorCode(searchParams.get("code"))}`)} />;
}

/** Decorative diagram: three services feeding one AniSync hub. Pure divs and SVG in theme colors. */
function SyncIllustration() {
  return (
    <div aria-hidden="true" className="relative h-[260px] w-[300px] shrink-0">
      <svg viewBox="0 0 300 260" className="absolute inset-0 h-full w-full text-default-300" fill="none">
        <path d="M40 80V120H150V160" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M150 80V160" stroke="currentColor" strokeWidth="2" />
        <path d="M260 80V120H150" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>

      {PANEL_SERVICES.map((service, i) => (
        <div
          key={service}
          className={`absolute top-0 flex h-20 w-20 items-center justify-center rounded-2xl border border-divider bg-content2 text-foreground ${
            ["left-0", "left-[110px]", "left-[220px]"][i]
          }`}
        >
          <ProviderIcon service={service} size={32} />
        </div>
      ))}

      <div className="absolute left-[102px] top-40 flex h-24 w-24 items-center justify-center rounded-3xl bg-primary text-primary-foreground">
        <RefreshCw size={32} strokeWidth={1.75} />
      </div>
    </div>
  );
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
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordsMismatch = isRegister && confirmPassword.length > 0 && password !== confirmPassword;
  const passwordTooShort = isRegister && passwordTouched && password.length < MIN_PASSWORD_LENGTH;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setConfirmTouched(true);
    setPasswordTouched(true);
    if (isRegister && (password.length < MIN_PASSWORD_LENGTH || password !== confirmPassword)) return;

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

  const footerLinkHref = isRegister ? "/login" : "/signup";

  return (
    // lg+: take the section out of main's flow and pin it to the body's full width (inset-x-0), so it
    // spans the viewport without 100vw (which counts the scrollbar). -mt-6 cancels main's pt-6 and
    // min-h is 100dvh minus the sticky navbar (4rem + 1px border, measured 65px).
    <section className="relative flex w-full flex-col lg:absolute lg:inset-x-0 lg:-mt-6 lg:min-h-[calc(100dvh-4rem-1px)] lg:flex-row">
      {/* Brand panel: desktop only. Flat surface, no gradients or shadows. */}
      <aside className="relative hidden shrink-0 flex-col justify-between gap-12 overflow-hidden bg-content1 p-12 lg:flex lg:min-h-[36rem] lg:w-1/2 xl:p-16">
        {/* Blurred backdrop: scale-110 keeps the blur's soft edges outside the clipped panel. */}
        <img
          src={PANEL_BACKGROUND_IMAGE}
          alt=""
          aria-hidden="true"
          loading="eager"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-background/60" />

        <span className="relative z-10 text-lg font-semibold tracking-tight">AniSync</span>

        {/* Absolutely centred on the aside so its midline matches the form column, regardless of the
            wordmark/text heights. pointer-events-none keeps the overlay from blocking the panel. */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <SyncIllustration />
        </div>

        <div className="relative z-10 flex max-w-md flex-col gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">{t("panelTitle")}</h2>
          <p className="text-sm leading-relaxed text-default-500">{t("panelText")}</p>
        </div>
      </aside>

      <div className="flex w-full flex-1 flex-col items-center justify-center px-5 py-10 sm:py-16 lg:w-1/2 lg:px-12">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{t(`${mode}.title`)}</h1>
            <p className="text-sm text-default-500">
              {isRegister && !isFirstUser ? t("register.subtitleNeutral") : t(`${mode}.subtitle`)}
            </p>
          </header>

          <div className="flex flex-col gap-6">
            <Suspense fallback={null}>
              <OAuthErrorNotice />
              <ResetSuccessNotice />
            </Suspense>

            {serverError && <Alert color="danger" variant="flat" title={serverError} />}

            <Form validationBehavior="native" onSubmit={onSubmit} className="flex w-full flex-col gap-4">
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
                size="lg"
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
                size="lg"
                isRequired
                onBlur={() => setPasswordTouched(true)}
                isInvalid={passwordTooShort}
                errorMessage={passwordTooShort ? t("passwordTooShort", { min: MIN_PASSWORD_LENGTH }) : undefined}
                value={password}
                onValueChange={setPassword}
                startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
                endContent={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    aria-pressed={showPassword}
                    className="flex h-11 w-11 items-center justify-center rounded-full text-default-500 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {showPassword ? (
                      <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
                    )}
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
                  size="lg"
                  isRequired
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

              {isRegister && (
                <p className="text-center text-xs text-default-500">
                  {(t.raw("legal.text") as string).split(/(\{terms\}|\{privacy\})/).map((part, i) => {
                    if (part === "{terms}") {
                      return (
                        <NextLink key={i} href="/terms" className="text-primary hover:underline">
                          {t("legal.terms")}
                        </NextLink>
                      );
                    }
                    if (part === "{privacy}") {
                      return (
                        <NextLink key={i} href="/privacy" className="text-primary hover:underline">
                          {t("legal.privacy")}
                        </NextLink>
                      );
                    }
                    return part;
                  })}
                </p>
              )}
            </Form>

            {providers.length > 0 && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3 text-sm text-default-500">
                  <Divider className="flex-1" />
                  <span>{t("orContinueWith")}</span>
                  <Divider className="flex-1" />
                </div>

                <div className="flex items-center justify-center gap-3">
                  {providers.map((service) => {
                    const label = t("continueWith", { service: SERVICE_LABELS[service] });
                    return (
                      <Button
                        key={service}
                        as="a"
                        href={`/api/connections/${service}/authorize?intent=${isRegister ? "register" : "login"}`}
                        aria-label={label}
                        title={label}
                        variant="bordered"
                        isIconOnly
                        size="lg"
                        radius="lg"
                        className="text-foreground"
                      >
                        <ProviderIcon service={service} size={22} />
                      </Button>
                    );
                  })}
                </div>

                {isRegister && providers.some((s) => s !== "LOGTO") && (
                  <p className="text-center text-sm text-default-500">{t("register.providerHint")}</p>
                )}
              </div>
            )}
          </div>

          <p className="flex flex-wrap items-center justify-center gap-1 text-center text-sm text-default-500">
            <span>{t(`${mode}.footerPrompt`)}</span>
            <Link as={NextLink} href={footerLinkHref} size="sm" color="primary" className="font-medium">
              {t(`${mode}.footerLink`)}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
