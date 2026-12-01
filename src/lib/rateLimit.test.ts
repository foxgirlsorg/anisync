import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, clientIpFromHeaders, emailRateKey } from "@/lib/rateLimit";

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

test("allows up to the limit, then rejects with a retry hint", () => {
  const c = clock();
  const limiter = createRateLimiter({ limit: 3, windowMs: 15 * 60_000, now: c.now });
  assert.deepEqual(limiter.consume("a"), { allowed: true, remaining: 2, retryAfterSeconds: 0 });
  assert.equal(limiter.consume("a").allowed, true);
  assert.equal(limiter.consume("a").allowed, true);
  const denied = limiter.consume("a");
  assert.equal(denied.allowed, false);
  assert.equal(denied.remaining, 0);
  assert.equal(denied.retryAfterSeconds, 900);
});

test("the window resets after windowMs", () => {
  const c = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: c.now });
  assert.equal(limiter.consume("k").allowed, true);
  assert.equal(limiter.consume("k").allowed, false);
  c.advance(59_999);
  assert.equal(limiter.consume("k").allowed, false);
  c.advance(1);
  assert.equal(limiter.consume("k").allowed, true);
});

test("retry-after counts down with the clock and is at least one second", () => {
  const c = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 10_000, now: c.now });
  limiter.consume("k");
  c.advance(9_500);
  assert.equal(limiter.consume("k").retryAfterSeconds, 1);
});

test("keys are independent", () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: clock().now });
  assert.equal(limiter.consume("ip:1").allowed, true);
  assert.equal(limiter.consume("ip:1").allowed, false);
  assert.equal(limiter.consume("ip:2").allowed, true);
});

test("rejected attempts do not extend the block", () => {
  const c = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: c.now });
  limiter.consume("k");
  c.advance(30_000);
  for (let i = 0; i < 5; i++) limiter.consume("k");
  c.advance(30_000);
  assert.equal(limiter.consume("k").allowed, true);
});

test("expired buckets are swept lazily", () => {
  const c = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, sweepIntervalMs: 1_000, now: c.now });
  limiter.consume("a");
  limiter.consume("b");
  assert.equal(limiter.size(), 2);
  c.advance(1_000);
  limiter.consume("c");
  assert.equal(limiter.size(), 1);
});

test("the key cap evicts the oldest entries", () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2, now: clock().now });
  limiter.consume("a");
  limiter.consume("b");
  limiter.consume("c");
  assert.equal(limiter.size(), 2);
});

test("client IP is the first x-forwarded-for entry, else unknown", () => {
  const headers = (map: Record<string, string>) => (name: string) => map[name] ?? null;
  assert.equal(clientIpFromHeaders(headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })), "203.0.113.7");
  assert.equal(clientIpFromHeaders(headers({ "x-forwarded-for": "  198.51.100.2  " })), "198.51.100.2");
  assert.equal(clientIpFromHeaders(headers({ "x-forwarded-for": " , 10.0.0.1" })), "unknown");
  assert.equal(clientIpFromHeaders(headers({})), "unknown");
});

test("email keys are case and whitespace insensitive and never contain the address", () => {
  assert.equal(emailRateKey(" User@Example.com "), emailRateKey("user@example.com"));
  assert.notEqual(emailRateKey("a@example.com"), emailRateKey("b@example.com"));
  assert.ok(!emailRateKey("user@example.com").includes("example"));
});
