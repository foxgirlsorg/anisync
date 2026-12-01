import { z } from "zod";
import { createLogger } from "@/lib/logger";
import type { CanonicalStatus } from "@/lib/providers/types";

/**
 * AniLiberty API v1 client (device-code / OTP login, no OAuth).
 * Endpoints and shapes are taken from the OpenAPI spec; anything the spec
 * leaves open is marked `UNVERIFIED`.
 */

const log = createLogger("aniliberty");

export const ANILIBERTY_USER_AGENT = "AniSync";
const REQUEST_TIMEOUT_MS = 20_000;
const MIN_INTERVAL_MS = 1_000;
const MAX_RETRIES = 3;
const BACKOFF_BASE_MS = 1_000;
const MAX_RETRY_AFTER_MS = 30_000;
/** UNVERIFIED: the spec sets no maxItems on the collections batch endpoints; 100 is a conservative chunk size. */
const COLLECTION_BATCH_SIZE = 100;
export const CATALOG_PAGE_LIMIT = 50; // spec: limit > 50 returns 422

// ---------------------------------------------------------------------------
// Status mapping
// ---------------------------------------------------------------------------

export const ANILIBERTY_COLLECTION_TYPES = ["PLANNED", "WATCHING", "WATCHED", "POSTPONED", "ABANDONED"] as const;
export type AnilibertyCollectionType = (typeof ANILIBERTY_COLLECTION_TYPES)[number];

const CANONICAL_TO_ANILIBERTY: Record<CanonicalStatus, AnilibertyCollectionType> = {
  PLANNING: "PLANNED",
  CURRENT: "WATCHING",
  COMPLETED: "WATCHED",
  PAUSED: "POSTPONED",
  DROPPED: "ABANDONED",
  // AniLiberty has no "repeating" collection; a re-watch is kept as WATCHING.
  REPEATING: "WATCHING",
};

const ANILIBERTY_TO_CANONICAL: Record<AnilibertyCollectionType, CanonicalStatus> = {
  PLANNED: "PLANNING",
  WATCHING: "CURRENT",
  WATCHED: "COMPLETED",
  POSTPONED: "PAUSED",
  ABANDONED: "DROPPED",
};

export function toAnilibertyStatus(status: CanonicalStatus): AnilibertyCollectionType {
  return CANONICAL_TO_ANILIBERTY[status];
}

export function fromAnilibertyStatus(type: AnilibertyCollectionType): CanonicalStatus {
  return ANILIBERTY_TO_CANONICAL[type];
}

export function isAnilibertyCollectionType(value: unknown): value is AnilibertyCollectionType {
  return typeof value === "string" && (ANILIBERTY_COLLECTION_TYPES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** 401/403: the stored token is no longer valid, so the connection must be reconnected. */
export class AnilibertyAuthError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`AniLiberty rejected the credentials (HTTP ${status}); the connection needs reconnecting`);
    this.name = "AnilibertyAuthError";
    this.status = status;
  }
}

/** Any other non-2xx response, network failure, timeout or unexpected response shape. */
export class AnilibertyApiError extends Error {
  readonly status: number;
  constructor(status: number, path: string, detail?: string) {
    super(`AniLiberty ${path} failed: ${status === 0 ? "network error or timeout" : `HTTP ${status}`}${detail ? ` (${detail})` : ""}`);
    this.name = "AnilibertyApiError";
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Response schemas (only the fields we use; unknown keys are stripped)
// ---------------------------------------------------------------------------

const otpResponseSchema = z.object({
  otp: z.object({ code: z.string(), expired_at: z.string().nullish() }),
  remaining_time: z.number().nullish(),
});
const loginResponseSchema = z.object({ token: z.string().min(1) });
const profileResponseSchema = z.object({
  id: z.number(),
  login: z.string().nullish(),
  nickname: z.string().nullish(),
});
const collectionIdsResponseSchema = z.array(z.tuple([z.number(), z.string()]));
const ratingResponseSchema = z.object({ release_id: z.number(), score: z.number().nullable() });

const optionalId = z.object({ id: z.number().nullable() }).nullish();
const catalogRowSchema = z.object({
  id: z.number(),
  mal: optionalId,
  shikimori: optionalId,
  name: z.object({ main: z.string().nullish(), english: z.string().nullish() }).nullish(),
});
const catalogResponseSchema = z.object({
  data: z.array(catalogRowSchema),
  meta: z.object({ pagination: z.object({ total_pages: z.number().nullish() }).nullish() }).nullish(),
});

export type AnilibertyProfile = { id: number; login: string | null; nickname: string | null };
export type AnilibertyOtp = { code: string; expiresAt: string | null; remainingSeconds: number | null };
export type OtpPollResult = { status: "pending" } | { status: "ok"; token: string };
export type CollectionEntry = { releaseId: number; type: AnilibertyCollectionType };
export type UnknownCollectionRow = { releaseId: number; rawType: string };
export type CollectionRead = { entries: CollectionEntry[]; unknownRows: UnknownCollectionRow[] };
export type CatalogRelease = { releaseId: number; malId: number | null; shikimoriId: number | null; name: string };
export type CatalogPage = { releases: CatalogRelease[]; totalPages: number | null };

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export type AnilibertyClientOptions = {
  /** Resolves the API base (no trailing slash). Defaults to the app setting, see resolveBaseUrl. */
  baseUrl?: () => Promise<string>;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  minIntervalMs?: number;
};

type SendOptions = {
  method: "GET" | "POST" | "DELETE";
  path: string;
  token?: string;
  body?: unknown;
  /** Extra statuses returned to the caller instead of being thrown (e.g. 401 while polling an OTP). */
  allow?: number[];
};

type SendResult = { status: number; data: unknown };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
}

function parseJsonText(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function parseOrThrow<T extends z.ZodType>(schema: T, data: unknown, path: string, status: number): z.infer<T> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new AnilibertyApiError(status, path, "unexpected response shape");
  return parsed.data;
}

export function createAnilibertyClient(options: AnilibertyClientOptions = {}) {
  const baseUrl = options.baseUrl ?? resolveBaseUrl;
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const minInterval = options.minIntervalMs ?? MIN_INTERVAL_MS;

  // Serial queue: every request waits for the previous one (including its retries) and
  // then for the minimum interval, so the client never sends more than ~1 request/second.
  let tail: Promise<unknown> = Promise.resolve();
  let lastEnd = -Infinity;
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(async () => {
      const wait = lastEnd + minInterval - now();
      if (wait > 0) await sleep(wait);
      try {
        return await task();
      } finally {
        lastEnd = now();
      }
    });
    tail = run.catch(() => undefined);
    return run;
  }

  async function attemptOnce(opts: SendOptions, url: string): Promise<{ status: number; data: unknown; retryAfterMs: number | null }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": ANILIBERTY_USER_AGENT,
    };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    try {
      const res = await fetchImpl(url, {
        method: opts.method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      return { status: res.status, data: parseJsonText(text), retryAfterMs: parseRetryAfter(res.headers.get("retry-after")) };
    } catch {
      // Deliberately not logging the error object: it may echo request details.
      throw new AnilibertyApiError(0, opts.path);
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendWithRetry(opts: SendOptions): Promise<SendResult> {
    const base = (await baseUrl()).replace(/\/+$/, "");
    const url = `${base}${opts.path}`;
    for (let attempt = 0; ; attempt++) {
      const { status, data, retryAfterMs } = await attemptOnce(opts, url);
      if (status >= 200 && status < 300) return { status, data };
      if (opts.allow?.includes(status)) return { status, data };
      if (status === 401 || status === 403) throw new AnilibertyAuthError(status);

      const retryable = status === 429 || status >= 500;
      if (retryable && attempt < MAX_RETRIES) {
        const waitMs = retryAfterMs ?? BACKOFF_BASE_MS * 2 ** attempt;
        log.warn("retrying request", { path: opts.path, status, attempt: attempt + 1, waitMs });
        await sleep(waitMs);
        continue;
      }
      throw new AnilibertyApiError(status, opts.path);
    }
  }

  function send(opts: SendOptions): Promise<SendResult> {
    return enqueue(() => sendWithRetry(opts));
  }

  // --- OTP (device-code) login -------------------------------------------

  /** Requests a one-time code. The user enters it at https://aniliberty.top/auth/otp/link-device. */
  async function startOtp(deviceId: string): Promise<AnilibertyOtp> {
    const { data } = await send({ method: "POST", path: "/accounts/otp/get", body: { device_id: deviceId } });
    const json = parseOrThrow(otpResponseSchema, data, "/accounts/otp/get", 200);
    return {
      code: json.otp.code,
      expiresAt: json.otp.expired_at ?? null,
      remainingSeconds: json.remaining_time ?? null,
    };
  }

  /**
   * Polls the OTP login. 401 means the code is not linked to a user yet, which is
   * reported as "pending". 500 is treated as pending too, because AniLiberty returns it
   * for a not-yet-approved code (verified against the live API). 404 (code unknown or
   * expired) and other errors are thrown.
   */
  async function pollOtp(code: string, deviceId: string): Promise<OtpPollResult> {
    if (!/^\d+$/.test(code)) throw new RangeError("OTP code must be numeric");
    const path = "/accounts/otp/login";
    const { status, data } = await send({
      method: "POST",
      path,
      // UNVERIFIED: spec types `code` as integer; a leading-zero code such as "058701" is sent as 58701.
      body: { code: Number(code), device_id: deviceId },
      allow: [401, 500],
    });
    if (status === 401 || status === 500) return { status: "pending" };
    const json = parseOrThrow(loginResponseSchema, data, path, status);
    return { status: "ok", token: json.token };
  }

  // --- Account ------------------------------------------------------------

  async function getProfile(token: string): Promise<AnilibertyProfile> {
    const path = "/accounts/users/me/profile";
    const { data, status } = await send({ method: "GET", path, token });
    const json = parseOrThrow(profileResponseSchema, data, path, status);
    return { id: json.id, login: json.login ?? null, nickname: json.nickname ?? null };
  }

  // --- Collections (anime only) -------------------------------------------

  /**
   * Reads every collection row. Rows with an unrecognised collection type are NOT dropped silently:
   * they come back in `unknownRows` so callers can report them, and the read counts as incomplete.
   * If rows exist but none has a known type, the response is treated as broken and this throws.
   */
  async function getCollectionRead(token: string): Promise<CollectionRead> {
    const path = "/accounts/users/me/collections/ids";
    const { data, status } = await send({ method: "GET", path, token });
    const rows = parseOrThrow(collectionIdsResponseSchema, data, path, status);
    const entries: CollectionEntry[] = [];
    const unknownRows: UnknownCollectionRow[] = [];
    for (const [releaseId, type] of rows) {
      if (isAnilibertyCollectionType(type)) entries.push({ releaseId, type });
      else unknownRows.push({ releaseId, rawType: type });
    }
    if (rows.length > 0 && entries.length === 0) {
      throw new AnilibertyApiError(status, path, "no collection row has a known type");
    }
    if (unknownRows.length > 0) {
      log.warn("collection rows with unrecognised types were not read", { count: unknownRows.length, total: rows.length });
    }
    return { entries, unknownRows };
  }

  /** Returns every release in a collection, with the collection type. Unknown types are logged and left out. */
  async function getCollectionIds(token: string): Promise<CollectionEntry[]> {
    return (await getCollectionRead(token)).entries;
  }

  /** Adds or moves releases into collections. Batched; each batch is one request. */
  async function addToCollections(token: string, items: CollectionEntry[]): Promise<void> {
    for (const batch of chunk(items, COLLECTION_BATCH_SIZE)) {
      await send({
        method: "POST",
        path: "/accounts/users/me/collections",
        token,
        body: batch.map((i) => ({ release_id: i.releaseId, type_of_collection: i.type })),
      });
    }
  }

  /** Removes releases from all collections. Batched; each batch is one request. */
  async function removeFromCollections(token: string, releaseIds: number[]): Promise<void> {
    for (const batch of chunk(releaseIds, COLLECTION_BATCH_SIZE)) {
      await send({
        method: "DELETE",
        path: "/accounts/users/me/collections",
        token,
        body: batch.map((id) => ({ release_id: id })),
      });
    }
  }

  // --- Ratings ------------------------------------------------------------

  /** Returns the user's score (1-10) for a release, or null if unrated. */
  async function getRating(token: string, releaseId: number): Promise<number | null> {
    const path = `/anime/releases/${releaseId}/rating`;
    const { data, status } = await send({ method: "GET", path, token });
    return parseOrThrow(ratingResponseSchema, data, path, status).score;
  }

  async function setRating(token: string, releaseId: number, score: number): Promise<void> {
    if (!Number.isInteger(score) || score < 1 || score > 10) throw new RangeError("Rating must be an integer from 1 to 10");
    await send({ method: "POST", path: `/anime/releases/${releaseId}/rating`, token, body: { score } });
  }

  async function deleteRating(token: string, releaseId: number): Promise<void> {
    await send({ method: "DELETE", path: `/anime/releases/${releaseId}/rating`, token });
  }

  // --- Catalog ------------------------------------------------------------

  /**
   * One page of the public anime catalog, with only the id, MAL id, Shikimori id and name.
   * `include` is sent as a literal comma list, which the spec documents as supported.
   */
  async function getCatalogPage(page: number): Promise<CatalogPage> {
    const path = `/anime/catalog/releases?limit=${CATALOG_PAGE_LIMIT}&page=${page}&include=id,mal.id,shikimori.id,name`;
    const { data, status } = await send({ method: "GET", path });
    const json = parseOrThrow(catalogResponseSchema, data, "/anime/catalog/releases", status);
    return {
      releases: json.data.map((row) => ({
        releaseId: row.id,
        malId: row.mal?.id ?? null,
        // UNVERIFIED: shikimori.id is assumed to equal the MAL id for anime (used only as a fallback by anilibertyIndex).
        shikimoriId: row.shikimori?.id ?? null,
        name: row.name?.main ?? row.name?.english ?? "",
      })),
      totalPages: json.meta?.pagination?.total_pages ?? null,
    };
  }

  return {
    startOtp,
    pollOtp,
    getProfile,
    getCollectionIds,
    getCollectionRead,
    addToCollections,
    removeFromCollections,
    getRating,
    setRating,
    deleteRating,
    getCatalogPage,
  };
}

/** Reads the configured API base at call time, so changes in settings apply without a restart. */
async function resolveBaseUrl(): Promise<string> {
  // Loaded lazily so that importing this module (e.g. from unit tests) does not pull in the database layer.
  const { getAnilibertyConfig } = await import("@/lib/settings");
  return (await getAnilibertyConfig()).apiBase;
}

const defaultClient = createAnilibertyClient();

export const startOtp = defaultClient.startOtp;
export const pollOtp = defaultClient.pollOtp;
export const getProfile = defaultClient.getProfile;
export const getCollectionIds = defaultClient.getCollectionIds;
export const getCollectionRead = defaultClient.getCollectionRead;
export const addToCollections = defaultClient.addToCollections;
export const removeFromCollections = defaultClient.removeFromCollections;
export const getRating = defaultClient.getRating;
export const setRating = defaultClient.setRating;
export const deleteRating = defaultClient.deleteRating;
export const getCatalogPage = defaultClient.getCatalogPage;
