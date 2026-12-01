"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert, Button, Card, CardBody, CardHeader, Form, Input } from "@heroui/react";
import { Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { PASSWORD_MIN_LENGTH } from "@/lib/accountValidation";

export default function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth.reset");
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mismatch = confirmTouched && confirmPassword.length > 0 && password !== confirmPassword;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setConfirmTouched(true);
    if (password !== confirmPassword) return;

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 429) setServerError(t("rateLimited"));
        else setServerError(data?.error === "invalidOrExpired" ? t("invalidOrExpired") : t("genericError"));
        setLoading(false);
        return;
      }
      router.push("/login?reset=success");
    } catch {
      setServerError(t("genericError"));
      setLoading(false);
    }
  }

  return (
    <div className="flex justify-center pt-4 sm:pt-10">
      <Card className="w-full max-w-sm border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-3 px-6 pt-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
            <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-default-500">{t("subtitle")}</p>
          </div>
        </CardHeader>

        <CardBody className="gap-4 px-6 py-6">
          {!token ? (
            <Alert color="danger" variant="flat" title={t("missingToken")} />
          ) : (
            <>
              {serverError && <Alert color="danger" variant="flat" title={serverError} />}
              <Form validationBehavior="native" onSubmit={onSubmit} className="flex w-full flex-col gap-4">
                <Input
                  name="password"
                  label={t("newPassword")}
                  labelPlacement="outside"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  variant="bordered"
                  isRequired
                  minLength={PASSWORD_MIN_LENGTH}
                  description={t("passwordHint", { min: PASSWORD_MIN_LENGTH })}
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
                <Input
                  name="confirmPassword"
                  label={t("confirmPassword")}
                  labelPlacement="outside"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  variant="bordered"
                  isRequired
                  value={confirmPassword}
                  onValueChange={setConfirmPassword}
                  onBlur={() => setConfirmTouched(true)}
                  isInvalid={mismatch}
                  errorMessage={mismatch ? t("passwordsMismatch") : undefined}
                  startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
                />
                <Button type="submit" color="primary" isLoading={loading} isDisabled={loading}>
                  {loading ? t("submitting") : t("submit")}
                </Button>
              </Form>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
