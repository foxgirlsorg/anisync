"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { addToast, Alert, Button, Card, CardBody, CardHeader, Input, Select, SelectItem } from "@heroui/react";
import { Eye, EyeOff, KeyRound, Languages, Lock, Mail, Save, UserRound, type LucideIcon } from "lucide-react";
import { isLocale, locales, localeLabels } from "@/i18n/config";
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  displayNameIssue,
  emailSchema,
  normalizeDisplayName,
} from "@/lib/accountValidation";

type Props = {
  displayName: string | null;
  email: string | null;
  hasPassword: boolean;
};

export default function AccountForm({ displayName, email, hasPassword }: Props) {
  const t = useTranslations("account");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-default-500">{t("subtitle")}</p>
      </div>

      <ProfileSection initialDisplayName={displayName} initialEmail={email} />
      <LanguageSection />
      <PasswordSection hasPassword={hasPassword} hasEmail={!!email} />
    </div>
  );
}

function SectionCard({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <Card className="border border-divider bg-content1 shadow-none">
        <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5">
          <h2 id={`${id}-heading`} className="flex items-center gap-2 font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {title}
          </h2>
          <p className="text-sm text-default-500">{description}</p>
        </CardHeader>
        <CardBody className="gap-4 px-5 pb-5 pt-4">{children}</CardBody>
      </Card>
    </section>
  );
}

function ProfileSection({ initialDisplayName, initialEmail }: { initialDisplayName: string | null; initialEmail: string | null }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [saved, setSaved] = useState({ displayName: initialDisplayName ?? "", email: initialEmail ?? "" });
  const [displayName, setDisplayName] = useState(saved.displayName);
  const [email, setEmail] = useState(saved.email);
  const [errors, setErrors] = useState<{ displayName?: string; email?: string }>({});
  const [saving, setSaving] = useState(false);

  const nameChanged = normalizeDisplayName(displayName) !== saved.displayName;
  const emailChanged = email.trim() !== saved.email;
  const dirty = nameChanged || emailChanged;

  function validate() {
    const next: { displayName?: string; email?: string } = {};
    const issue = displayNameIssue(displayName);
    if (issue === "empty") next.displayName = t("profile.displayNameEmpty");
    if (issue === "tooLong") next.displayName = t("profile.displayNameTooLong", { max: DISPLAY_NAME_MAX_LENGTH });

    const trimmed = email.trim();
    if (trimmed === "" && saved.email !== "") next.email = t("profile.emailCannotClear");
    else if (emailChanged && !emailSchema.safeParse(trimmed).success) next.email = t("profile.emailInvalid");
    return next;
  }

  async function save() {
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0 || !dirty) return;

    const body: { displayName?: string; email?: string } = {};
    if (nameChanged) body.displayName = normalizeDisplayName(displayName);
    if (emailChanged) body.email = email.trim();

    setSaving(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 409) {
        setErrors({ email: t("profile.emailTaken") });
        return;
      }
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { user: { displayName: string | null; email: string | null } };
      const updated = { displayName: data.user.displayName ?? "", email: data.user.email ?? "" };
      setSaved(updated);
      setDisplayName(updated.displayName);
      setEmail(updated.email);
      addToast({ title: t("profile.saved"), color: "success", variant: "flat" });
      router.refresh();
    } catch {
      addToast({ title: t("profile.saveFailed"), color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard id="profile" icon={UserRound} title={t("profile.title")} description={t("profile.description")}>
      <Input
        name="displayName"
        label={t("profile.displayName")}
        labelPlacement="outside"
        variant="bordered"
        autoComplete="nickname"
        value={displayName}
        onValueChange={(v) => {
          setDisplayName(v);
          setErrors((e) => ({ ...e, displayName: undefined }));
        }}
        description={t("profile.displayNameHelp", { max: DISPLAY_NAME_MAX_LENGTH })}
        isInvalid={!!errors.displayName}
        errorMessage={errors.displayName}
        isDisabled={saving}
      />

      <Input
        type="email"
        name="email"
        label={t("profile.email")}
        labelPlacement="outside"
        placeholder={t("profile.emailPlaceholder")}
        variant="bordered"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck="false"
        value={email}
        onValueChange={(v) => {
          setEmail(v);
          setErrors((e) => ({ ...e, email: undefined }));
        }}
        description={t("profile.emailHelp")}
        isInvalid={!!errors.email}
        errorMessage={errors.email}
        isDisabled={saving}
        startContent={<Mail size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
      />

      <div className="flex justify-end">
        <Button
          color="primary"
          className="w-full font-medium sm:w-auto"
          startContent={<Save size={16} strokeWidth={1.75} aria-hidden="true" />}
          isLoading={saving}
          isDisabled={!dirty || saving}
          onPress={() => void save()}
        >
          {t("profile.save")}
        </Button>
      </div>
    </SectionCard>
  );
}

function LanguageSection() {
  const t = useTranslations("account");
  const router = useRouter();
  const current = useLocale();
  const [pending, setPending] = useState(false);

  async function change(next: string) {
    if (next === current || pending) return;
    setPending(true);
    try {
      const res = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next }),
      });
      if (!res.ok) throw new Error();
      addToast({ title: t("language.saved"), color: "success", variant: "flat" });
      router.refresh();
    } catch {
      addToast({ title: t("language.saveFailed"), color: "danger", variant: "flat" });
    } finally {
      setPending(false);
    }
  }

  return (
    <SectionCard id="language" icon={Languages} title={t("language.title")} description={t("language.description")}>
      <Select
        label={t("language.label")}
        labelPlacement="outside"
        variant="bordered"
        selectedKeys={[current]}
        disallowEmptySelection
        isDisabled={pending}
        onSelectionChange={(keys) => {
          const next = Array.from(keys)[0];
          if (isLocale(next)) void change(next);
        }}
      >
        {locales.map((code) => (
          <SelectItem key={code}>{localeLabels[code]}</SelectItem>
        ))}
      </Select>
    </SectionCard>
  );
}

function PasswordSection({ hasPassword: initialHasPassword, hasEmail }: { hasPassword: boolean; hasEmail: boolean }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState(initialHasPassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function validate() {
    const next: { current?: string; next?: string; confirm?: string } = {};
    if (hasPassword && currentPassword.length === 0) next.current = t("password.currentRequired");
    if (newPassword.length < PASSWORD_MIN_LENGTH) next.next = t("password.tooShort", { min: PASSWORD_MIN_LENGTH });
    if (newPassword !== confirmPassword) next.confirm = t("password.mismatch");
    return next;
  }

  async function save() {
    setServerError(null);
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(hasPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 400 && data?.error === "currentPasswordIncorrect") {
        setErrors({ current: t("password.currentIncorrect") });
        return;
      }
      if (res.status === 400 && data?.error === "emailRequired") {
        setServerError(t("password.emailRequired"));
        return;
      }
      if (!res.ok) throw new Error();

      setHasPassword(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors({});
      addToast({ title: t("password.saved"), color: "success", variant: "flat" });
      router.refresh();
    } catch {
      setServerError(t("genericError"));
      addToast({ title: t("password.saveFailed"), color: "danger", variant: "flat" });
    } finally {
      setSaving(false);
    }
  }

  const visibility = {
    type: showPassword ? "text" : "password",
    endContent: (
      <button
        type="button"
        onClick={() => setShowPassword((v) => !v)}
        aria-label={showPassword ? t("password.hide") : t("password.show")}
        aria-pressed={showPassword}
        className="flex h-9 w-9 items-center justify-center rounded-full text-default-500 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
      >
        {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
      </button>
    ),
  } as const;

  return (
    <SectionCard
      id="password"
      icon={KeyRound}
      title={t(hasPassword ? "password.titleChange" : "password.titleSet")}
      description={t(hasPassword ? "password.descriptionChange" : "password.descriptionSet")}
    >
      {!hasEmail && <Alert color="warning" variant="flat" title={t("password.emailRequired")} />}
      {serverError && <Alert color="danger" variant="flat" title={serverError} />}

      {hasPassword && (
        <Input
          name="currentPassword"
          label={t("password.current")}
          labelPlacement="outside"
          variant="bordered"
          autoComplete="current-password"
          type={visibility.type}
          endContent={visibility.endContent}
          startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
          value={currentPassword}
          onValueChange={(v) => {
            setCurrentPassword(v);
            setErrors((e) => ({ ...e, current: undefined }));
          }}
          isInvalid={!!errors.current}
          errorMessage={errors.current}
          isDisabled={saving}
        />
      )}

      <Input
        name="newPassword"
        label={t("password.new")}
        labelPlacement="outside"
        variant="bordered"
        autoComplete="new-password"
        type={visibility.type}
        endContent={hasPassword ? undefined : visibility.endContent}
        description={t("password.hint", { min: PASSWORD_MIN_LENGTH })}
        startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
        value={newPassword}
        onValueChange={(v) => {
          setNewPassword(v);
          setErrors((e) => ({ ...e, next: undefined }));
        }}
        isInvalid={!!errors.next}
        errorMessage={errors.next}
        isDisabled={saving}
      />

      <Input
        name="confirmPassword"
        label={t("password.confirm")}
        labelPlacement="outside"
        variant="bordered"
        autoComplete="new-password"
        type={visibility.type}
        value={confirmPassword}
        onValueChange={(v) => {
          setConfirmPassword(v);
          setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        isInvalid={!!errors.confirm}
        errorMessage={errors.confirm}
        isDisabled={saving}
        startContent={<Lock size={16} strokeWidth={1.75} className="text-default-400" aria-hidden="true" />}
      />

      <div className="flex justify-end">
        <Button
          color="primary"
          className="w-full font-medium sm:w-auto"
          isLoading={saving}
          isDisabled={!hasEmail || saving}
          onPress={() => void save()}
        >
          {t(hasPassword ? "password.submitChange" : "password.submitSet")}
        </Button>
      </div>
    </SectionCard>
  );
}
