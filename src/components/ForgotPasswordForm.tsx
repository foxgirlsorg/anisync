"use client";

import { useState } from "react";
import NextLink from "next/link";
import { useTranslations } from "next-intl";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Form, Input, Link } from "@heroui/react";
import { Mail, MailQuestionMark } from "lucide-react";

export default function ForgotPasswordForm({ enabled }: { enabled: boolean }) {
  const t = useTranslations("auth.forgot");
  const [email, setEmail] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        setServerError(t("rateLimited"));
        return;
      }
      if (res.status === 400) {
        setServerError(t("invalidEmail"));
        return;
      }
      if (!res.ok) {
        setServerError(t("genericError"));
        return;
      }
      // Same message whether or not the account exists.
      setSent(true);
    } catch {
      setServerError(t("genericError"));
    } finally {
      setLoading(false);
    }
  }

  const Icon = enabled ? Mail : MailQuestionMark;

  return (
    <div className="flex justify-center pt-4 sm:pt-10">
      <Card className="w-full max-w-sm border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-3 px-6 pt-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">{enabled ? t("title") : t("unavailableTitle")}</h1>
            <p className="text-sm text-default-500">{enabled ? t("subtitle") : t("unavailableBody")}</p>
          </div>
        </CardHeader>

        <CardBody className="gap-4 px-6 py-6">
          {!enabled ? null : sent ? (
            <Alert color="success" variant="flat" title={t("sent")} />
          ) : (
            <>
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
                  isRequired
                  value={email}
                  onValueChange={setEmail}
                  startContent={<Mail size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
                />
                <Button type="submit" color="primary" fullWidth size="lg" isLoading={loading} isDisabled={loading}>
                  {loading ? t("submitting") : t("submit")}
                </Button>
              </Form>
            </>
          )}
        </CardBody>

        <CardFooter className="justify-center border-t border-divider px-6 py-4 text-sm text-default-500">
          <Link as={NextLink} href="/login" size="sm" color="primary" className="font-medium">
            {t("backToLogin")}
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
