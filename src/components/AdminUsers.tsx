"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  addToast,
  Button,
  Card,
  CardBody,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import {
  Copy,
  EllipsisVertical,
  KeyRound,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash,
  TriangleAlert,
  Users,
} from "lucide-react";
import { SERVICE_INITIALS, SERVICE_LABELS } from "@/lib/constants";
import { emailSchema } from "@/lib/accountValidation";
import type { AdminUserRow, AdminUsersResult } from "@/lib/adminUsers";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const KNOWN_STATUSES = ["success", "error", "running"] as const;
const ICON = { size: 14, strokeWidth: 1.75, "aria-hidden": true } as const;

/** Service names and initials; unknown ids (from a newer server) fall back to the raw id. */
function serviceName(service: string): string {
  return service in SERVICE_LABELS ? SERVICE_LABELS[service as keyof typeof SERVICE_LABELS] : service;
}
function serviceInitial(service: string): string {
  return service in SERVICE_INITIALS ? SERVICE_INITIALS[service as keyof typeof SERVICE_INITIALS] : service.charAt(0);
}

type LoadState = { status: "loading" } | { status: "error" } | { status: "ready"; data: AdminUsersResult };

/** Error codes returned by the admin user routes. Anything else maps to "generic". */
const KNOWN_ERRORS = [
  "notFound",
  "emailTaken",
  "emailRequired",
  "invalidEmail",
  "invalidInput",
  "nothingToUpdate",
  "cannotDeleteSelf",
  "cannotDemoteSelf",
  "lastAdmin",
] as const;

type Dialog =
  | { kind: "email"; user: AdminUserRow }
  | { kind: "demote"; user: AdminUserRow }
  | { kind: "delete"; user: AdminUserRow }
  | { kind: "link"; user: AdminUserRow; url: string; expiresAt: string };

type ApiResult = { ok: true; data: Record<string, unknown> } | { ok: false; code: string };

async function callAdminApi(url: string, init?: RequestInit): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, code: typeof data.error === "string" ? data.error : "generic" };
    return { ok: true, data };
  } catch {
    return { ok: false, code: "generic" };
  }
}

export default function AdminUsers() {
  const t = useTranslations("admin.users");
  const format = useFormatter();

  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Debounce typing into the query; a changed query starts again on page 1.
  const lastQuery = useRef("");
  useEffect(() => {
    const handle = setTimeout(() => {
      const next = input.trim();
      if (next === lastQuery.current) return;
      lastQuery.current = next;
      setQuery(next);
      setPage(1);
      setState({ status: "loading" });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [input]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, page: String(page), pageSize: String(PAGE_SIZE) });
    fetch(`/api/admin/users?${params.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as AdminUsersResult;
      })
      .then((data) => setState({ status: "ready", data }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [query, page, reloadKey]);

  const goToPage = (next: number) => {
    setState({ status: "loading" });
    setPage(next);
  };

  const retry = () => {
    setState({ status: "loading" });
    setReloadKey((k) => k + 1);
  };

  // Refetches the list in place: the current rows stay on screen until the new page arrives.
  const refresh = () => setReloadKey((k) => k + 1);

  const now = new Date();
  const dateLabel = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });
  const relativeLabel = (iso: string) => format.relativeTime(new Date(iso), now);
  const statusLabel = (status: string) =>
    (KNOWN_STATUSES as readonly string[]).includes(status) ? t(`status.${status}`) : status;
  const statusColor = (status: string) =>
    status === "success" ? "success" : status === "error" ? "danger" : "default";

  const data = state.status === "ready" ? state.data : null;
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const users = data?.users ?? [];

  const nameOf = (user: AdminUserRow) => user.displayName ?? user.email ?? t("unnamed");
  const errorText = (code: string) =>
    (KNOWN_ERRORS as readonly string[]).includes(code) ? t(`errors.${code}`) : t("errors.generic");

  const closeDialog = () => {
    if (busy) return;
    setDialog(null);
    setEmailError(null);
    setLinkCopied(false);
  };

  const notify = (color: "success" | "danger", title: string, description?: string) =>
    addToast({ title, description, color, variant: "flat" });

  // Last-admin and self rules are enforced by the server; the menu also disables them to avoid dead clicks.
  const adminCount = data?.adminCount ?? 0;
  const cannotChangeAdmin = (user: AdminUserRow) => user.isSelf || (user.isAdmin && adminCount <= 1);

  const openEmailDialog = (user: AdminUserRow) => {
    setEmailDraft(user.email ?? "");
    setEmailError(null);
    setDialog({ kind: "email", user });
  };

  const saveEmail = async (user: AdminUserRow) => {
    const checked = emailSchema.safeParse(emailDraft);
    if (!checked.success) {
      setEmailError(t("errors.invalidEmail"));
      return;
    }
    if (checked.data === user.email) {
      setDialog(null);
      return;
    }
    setBusy(true);
    const res = await callAdminApi(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      body: JSON.stringify({ email: checked.data }),
    });
    setBusy(false);
    if (!res.ok) {
      // Field errors stay in the dialog so the admin can correct the address.
      if (res.code === "emailTaken" || res.code === "invalidEmail" || res.code === "emailRequired") {
        setEmailError(errorText(res.code));
      } else {
        notify("danger", t("errors.generic"));
        setDialog(null);
      }
      return;
    }
    setDialog(null);
    notify("success", t("toasts.emailSaved"));
    refresh();
  };

  const setRole = async (user: AdminUserRow, makeAdmin: boolean) => {
    setBusy(true);
    const res = await callAdminApi(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role: makeAdmin ? "admin" : "user" }),
    });
    setBusy(false);
    setDialog(null);
    if (!res.ok) {
      notify("danger", errorText(res.code));
      return;
    }
    notify("success", makeAdmin ? t("toasts.promoted") : t("toasts.demoted"), nameOf(user));
    refresh();
  };

  const deleteUser = async (user: AdminUserRow) => {
    setBusy(true);
    const res = await callAdminApi(`/api/admin/users/${user.id}`, { method: "DELETE" });
    setBusy(false);
    setDialog(null);
    if (!res.ok) {
      notify("danger", errorText(res.code));
      return;
    }
    notify("success", t("toasts.deleted"), nameOf(user));
    refresh();
  };

  const createResetLink = async (user: AdminUserRow) => {
    setBusy(true);
    const res = await callAdminApi(`/api/admin/users/${user.id}/reset-link`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      notify("danger", errorText(res.code));
      return;
    }
    setLinkCopied(false);
    setDialog({ kind: "link", user, url: String(res.data.url), expiresAt: String(res.data.expiresAt) });
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
    } catch {
      notify("danger", t("errors.copyFailed"));
    }
  };

  const actionsView = (user: AdminUserRow) => (
    <Dropdown placement="bottom-end">
      <DropdownTrigger>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          aria-label={t("actions.open", { name: nameOf(user) })}
          isDisabled={busy}
        >
          <EllipsisVertical size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </DropdownTrigger>
      <DropdownMenu aria-label={t("actions.open", { name: nameOf(user) })}>
        <DropdownItem
          key="email"
          startContent={<Pencil {...ICON} />}
          onPress={() => openEmailDialog(user)}
        >
          {t("actions.editEmail")}
        </DropdownItem>
        {user.isAdmin ? (
          <DropdownItem
            key="demote"
            startContent={<ShieldOff {...ICON} />}
            isDisabled={cannotChangeAdmin(user)}
            description={user.isSelf ? t("actions.selfHint") : undefined}
            onPress={() => setDialog({ kind: "demote", user })}
          >
            {t("actions.demote")}
          </DropdownItem>
        ) : (
          <DropdownItem
            key="promote"
            startContent={<ShieldCheck {...ICON} />}
            onPress={() => setRole(user, true)}
          >
            {t("actions.promote")}
          </DropdownItem>
        )}
        <DropdownItem
          key="reset"
          startContent={<KeyRound {...ICON} />}
          isDisabled={!user.email}
          description={!user.email ? t("actions.resetNeedsEmail") : undefined}
          onPress={() => createResetLink(user)}
        >
          {t("actions.resetPassword")}
        </DropdownItem>
        <DropdownItem
          key="delete"
          className="text-danger"
          color="danger"
          startContent={<Trash {...ICON} />}
          isDisabled={cannotChangeAdmin(user) || user.isSelf}
          description={user.isSelf ? t("actions.selfHint") : undefined}
          onPress={() => setDialog({ kind: "delete", user })}
        >
          {t("actions.delete")}
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );

  const methodChip = (user: AdminUserRow) => (
    <Chip size="sm" variant="flat" color={user.registrationMethod === "password" ? "default" : "secondary"}>
      {t(`method.${user.registrationMethod}`)}
    </Chip>
  );

  const servicesView = (user: AdminUserRow) =>
    user.connections.length === 0 ? (
      <span className="text-xs text-default-500">{t("noServices")}</span>
    ) : (
      <div className="flex flex-wrap gap-1.5">
        {user.connections.map((c) => (
          <span
            key={c.service}
            role="img"
            title={c.externalUsername ? `${serviceName(c.service)}: ${c.externalUsername}` : serviceName(c.service)}
            aria-label={c.externalUsername ? `${serviceName(c.service)}: ${c.externalUsername}` : serviceName(c.service)}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-default-100 text-xs font-semibold"
          >
            {serviceInitial(c.service)}
          </span>
        ))}
      </div>
    );

  const syncView = (user: AdminUserRow) => (
    <div className="flex flex-col gap-1 text-xs">
      <span className="text-sm">
        {user.sourceService ? serviceName(user.sourceService) : t("noSource")}
      </span>
      <Chip size="sm" variant="flat" color={user.autoSyncEnabled ? "success" : "default"} className="w-fit">
        {user.autoSyncEnabled ? t("autoSyncOn") : t("autoSyncOff")}
      </Chip>
    </div>
  );

  const runsView = (user: AdminUserRow) => (
    <div className="flex flex-col gap-1">
      <span className="text-sm tabular-nums">{t("runs", { count: user.runCount })}</span>
      {user.lastRunAt && user.lastRunStatus ? (
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-default-500">
          <time dateTime={user.lastRunAt}>{relativeLabel(user.lastRunAt)}</time>
          <Chip size="sm" variant="flat" color={statusColor(user.lastRunStatus)}>
            {statusLabel(user.lastRunStatus)}
          </Chip>
        </span>
      ) : null}
    </div>
  );

  const joinedView = (user: AdminUserRow) => (
    <div className="flex flex-col gap-0.5 text-xs">
      <time dateTime={user.createdAt} className="text-sm">
        {dateLabel(user.createdAt)}
      </time>
      <span className="text-default-500">{relativeLabel(user.createdAt)}</span>
    </div>
  );

  const emptyText = query ? t("emptySearch", { query }) : t("empty");

  return (
    <section aria-labelledby="admin-users-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="admin-users-heading" className="flex items-center gap-2 font-medium">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Users size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {t("title")}
          </h2>
          <p className="text-sm text-default-500">{t("subtitle")}</p>
        </div>
        {data && <Chip size="sm" variant="flat" className="tabular-nums">{t("total", { count: total })}</Chip>}
      </div>

      <Input
        type="search"
        aria-label={t("search.label")}
        placeholder={t("search.placeholder")}
        value={input}
        onValueChange={setInput}
        isClearable
        startContent={<Search size={16} strokeWidth={1.75} aria-hidden="true" className="text-default-500" />}
        maxLength={100}
        variant="bordered"
        classNames={{ inputWrapper: "bg-content1 border-divider" }}
      />

      <Card className="border border-divider bg-content1 shadow-none">
        <CardBody className="p-0" aria-busy={state.status === "loading"}>
          {state.status === "loading" && !data ? (
            <div className="flex flex-col gap-2 p-4" role="status">
              <span className="sr-only">{t("loading")}</span>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-medium" />
              ))}
            </div>
          ) : state.status === "error" ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center" role="alert">
              <TriangleAlert size={20} strokeWidth={1.75} aria-hidden="true" className="text-danger" />
              <p className="text-sm text-danger">{t("error")}</p>
              <Button size="sm" variant="flat" onPress={retry} startContent={<RefreshCw {...ICON} />}>
                {t("retry")}
              </Button>
            </div>
          ) : users.length === 0 ? (
            <p className="p-6 text-center text-sm text-default-500">{emptyText}</p>
          ) : (
            <>
              {/* Table from sm up */}
              <div className="hidden sm:block">
                <Table aria-label={t("title")} removeWrapper>
                  <TableHeader>
                    <TableColumn>{t("columns.user")}</TableColumn>
                    <TableColumn>{t("columns.method")}</TableColumn>
                    <TableColumn>{t("columns.services")}</TableColumn>
                    <TableColumn>{t("columns.joined")}</TableColumn>
                    <TableColumn>{t("columns.sync")}</TableColumn>
                    <TableColumn>{t("columns.runs")}</TableColumn>
                    <TableColumn>{t("columns.actions")}</TableColumn>
                  </TableHeader>
                  <TableBody items={users}>
                    {(user) => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                              <span className="break-all">{nameOf(user)}</span>
                              {user.isAdmin && (
                                <Chip size="sm" variant="flat" color="primary" startContent={<ShieldCheck {...ICON} />}>
                                  {t("admin")}
                                </Chip>
                              )}
                            </span>
                            {user.email ? (
                              <span className="break-all text-xs text-default-500">{user.email}</span>
                            ) : (
                              <span className="text-xs text-default-500">{t("noEmail")}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>{methodChip(user)}</TableCell>
                        <TableCell>{servicesView(user)}</TableCell>
                        <TableCell>{joinedView(user)}</TableCell>
                        <TableCell>{syncView(user)}</TableCell>
                        <TableCell>{runsView(user)}</TableCell>
                        <TableCell>{actionsView(user)}</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Stacked cards below sm */}
              <ul className="flex flex-col gap-2 p-3 sm:hidden">
                {users.map((user) => (
                  <li key={user.id}>
                    <Card className="border border-divider bg-background shadow-none">
                      <CardBody className="flex flex-col gap-3 p-4">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                              <span className="break-all">{nameOf(user)}</span>
                              {user.isAdmin && (
                                <Chip size="sm" variant="flat" color="primary" startContent={<ShieldCheck {...ICON} />}>
                                  {t("admin")}
                                </Chip>
                              )}
                            </span>
                            {user.email ? (
                              <span className="break-all text-xs text-default-500">{user.email}</span>
                            ) : (
                              <span className="text-xs text-default-500">{t("noEmail")}</span>
                            )}
                          </div>
                          {actionsView(user)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {methodChip(user)}
                          {servicesView(user)}
                        </div>
                        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                          <dt className="text-default-500">{t("columns.joined")}</dt>
                          <dd>{joinedView(user)}</dd>
                          <dt className="text-default-500">{t("columns.sync")}</dt>
                          <dd>{syncView(user)}</dd>
                          <dt className="text-default-500">{t("columns.runs")}</dt>
                          <dd>{runsView(user)}</dd>
                        </dl>
                      </CardBody>
                    </Card>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardBody>
      </Card>

      {data && totalPages > 1 && (
        <div className="flex justify-center">
          <Pagination
            aria-label={t("pagination")}
            total={totalPages}
            page={page}
            onChange={goToPage}
            size="sm"
            showControls
            isCompact
          />
        </div>
      )}

      <Modal isOpen={dialog?.kind === "email"} onClose={closeDialog} placement="center" backdrop="blur">
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex items-center gap-2">
                <Mail size={18} strokeWidth={1.75} aria-hidden="true" className="text-primary" />
                {t("emailDialog.title")}
              </ModalHeader>
              <ModalBody>
                <Input
                  type="email"
                  autoFocus
                  label={t("emailDialog.label")}
                  labelPlacement="outside"
                  placeholder={t("emailDialog.placeholder")}
                  variant="bordered"
                  autoCapitalize="none"
                  spellCheck="false"
                  maxLength={254}
                  value={emailDraft}
                  onValueChange={(v) => {
                    setEmailDraft(v);
                    setEmailError(null);
                  }}
                  isInvalid={emailError !== null}
                  errorMessage={emailError ?? undefined}
                  isRequired
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" onPress={closeDialog} isDisabled={busy}>
                  {t("cancel")}
                </Button>
                <Button
                  color="primary"
                  isLoading={busy}
                  onPress={() => dialog?.kind === "email" && saveEmail(dialog.user)}
                >
                  {t("emailDialog.save")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <Modal isOpen={dialog?.kind === "demote"} onClose={closeDialog} placement="center" backdrop="blur">
        <ModalContent>
          {() => (
            <>
              <ModalHeader>
                {dialog?.kind === "demote" ? t("demoteDialog.title", { name: nameOf(dialog.user) }) : ""}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">{t("demoteDialog.body")}</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" onPress={closeDialog} isDisabled={busy}>
                  {t("cancel")}
                </Button>
                <Button
                  color="warning"
                  isLoading={busy}
                  onPress={() => dialog?.kind === "demote" && setRole(dialog.user, false)}
                >
                  {t("demoteDialog.confirm")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <Modal isOpen={dialog?.kind === "delete"} onClose={closeDialog} placement="center" backdrop="blur">
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex items-center gap-2 text-danger">
                <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
                {dialog?.kind === "delete" ? t("deleteDialog.title", { name: nameOf(dialog.user) }) : ""}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">
                  {dialog?.kind === "delete"
                    ? t("deleteDialog.body", { email: dialog.user.email ?? t("noEmail") })
                    : ""}
                </p>
                <p className="text-sm text-default-500">{t("deleteDialog.data")}</p>
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" onPress={closeDialog} isDisabled={busy}>
                  {t("cancel")}
                </Button>
                <Button
                  color="danger"
                  isLoading={busy}
                  onPress={() => dialog?.kind === "delete" && deleteUser(dialog.user)}
                >
                  {t("deleteDialog.confirm")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <Modal isOpen={dialog?.kind === "link"} onClose={closeDialog} placement="center" backdrop="blur">
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex items-center gap-2">
                <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" className="text-primary" />
                {t("linkDialog.title")}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-default-500">
                  {dialog?.kind === "link" ? t("linkDialog.body", { name: nameOf(dialog.user) }) : ""}
                </p>
                {dialog?.kind === "link" && (
                  <Input
                    readOnly
                    aria-label={t("linkDialog.title")}
                    value={dialog.url}
                    onFocus={(e) => e.currentTarget.select()}
                    variant="bordered"
                    classNames={{ input: "font-mono text-xs" }}
                    endContent={
                      <Button
                        size="sm"
                        variant="flat"
                        onPress={() => dialog.kind === "link" && copyLink(dialog.url)}
                        startContent={linkCopied ? <ShieldCheck {...ICON} /> : <Copy {...ICON} />}
                      >
                        {linkCopied ? t("linkDialog.copied") : t("linkDialog.copy")}
                      </Button>
                    }
                  />
                )}
                {dialog?.kind === "link" && (
                  <p className="text-xs text-default-500">
                    {t("linkDialog.expires", {
                      time: format.dateTime(new Date(dialog.expiresAt), { dateStyle: "medium", timeStyle: "short" }),
                    })}
                  </p>
                )}
              </ModalBody>
              <ModalFooter>
                <Button variant="flat" onPress={closeDialog}>
                  {t("linkDialog.close")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </section>
  );
}
