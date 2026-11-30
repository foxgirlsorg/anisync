"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import { RefreshCw, Search, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import { SERVICE_INITIALS, SERVICE_LABELS } from "@/lib/constants";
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

export default function AdminUsers() {
  const t = useTranslations("admin.users");
  const format = useFormatter();

  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });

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
    </section>
  );
}
