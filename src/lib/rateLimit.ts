import { createHash } from "node:crypto";

/**
 * Small fixed-window rate limiter for auth endpoints.
 *
 * NOTE: state lives in memory and is per process. Each server process (and each Next route module
 * bundle) keeps its own counters, so with several instances the effective limit multiplies and a
 * restart resets everything. That is acceptable for a single self-hosted instance; move the counters
 * to a shared store before running more than one.
 */

export type RateLimitDecision = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export type RateLimiter = {
  /** Counts one attempt for `key` and reports whether it is within the limit. Rejected attempts are not counted. */
  consume(key: string): RateLimitDecision;
  /** Number of keys currently held (for tests and diagnostics). */
  size(): number;
};

export type RateLimiterOptions = {
  limit: number;
  windowMs: number;
  /** Injectable clock for tests. Defaults to Date.now. */
  now?: () => number;
  /** Expired buckets are swept at most this often. Defaults to windowMs. */
  sweepIntervalMs?: number;
  /** Upper bound on tracked keys so a flood of distinct keys cannot grow memory without limit. */
  maxKeys?: number;
};

type Bucket = { count: number; resetAt: number };

export function createRateLimiter(opts: RateLimiterOptions): RateLimiter {
  const { limit, windowMs } = opts;
  const now = opts.now ?? Date.now;
  const sweepIntervalMs = opts.sweepIntervalMs ?? windowMs;
  const maxKeys = opts.maxKeys ?? 50_000;
  const buckets = new Map<string, Bucket>();
  let nextSweepAt = now() + sweepIntervalMs;

  // Runs lazily from consume(), so no timer keeps the process alive.
  function sweep(at: number) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= at) buckets.delete(key);
    }
    nextSweepAt = at + sweepIntervalMs;
  }

  // Buckets are re-inserted when their window restarts, so Map order is expiry order and the
  // first key is always the one closest to expiring.
  function evictOldest() {
    const oldest = buckets.keys().next().value;
    if (oldest !== undefined) buckets.delete(oldest);
  }

  return {
    consume(key) {
      const at = now();
      if (at >= nextSweepAt) sweep(at);

      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= at) {
        if (bucket) buckets.delete(key);
        else if (buckets.size >= maxKeys) evictOldest();
        bucket = { count: 0, resetAt: at + windowMs };
        buckets.set(key, bucket);
      }

      if (bucket.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - at) / 1000)),
        };
      }
      bucket.count += 1;
      return { allowed: true, remaining: limit - bucket.count, retryAfterSeconds: 0 };
    },
    size() {
      return buckets.size;
    },
  };
}

/**
 * Client address for per-IP limits. Takes the first x-forwarded-for entry. That header is only
 * trustworthy when a reverse proxy overwrites it; without one a client can send any value, so the
 * per-IP limit can be evaded. Falls back to "unknown" when the header is absent.
 */
export function clientIpFromHeaders(get: (name: string) => string | null): string {
  const first = get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || "unknown";
}

/** Key for per-email limits. Hashed so raw addresses are never held in memory as map keys. */
export function emailRateKey(email: string): string {
  const digest = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  return `email:${digest}`;
}

export function ipRateKey(ip: string): string {
  return `ip:${ip}`;
}
