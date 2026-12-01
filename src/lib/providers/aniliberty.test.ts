import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AnilibertyAuthError,
  createAnilibertyClient,
  fromAnilibertyStatus,
  toAnilibertyStatus,
  type AnilibertyCollectionType,
} from "@/lib/providers/aniliberty";
import type { CanonicalStatus } from "@/lib/providers/types";

// --- status mapping ---------------------------------------------------------

test("canonical -> AniLiberty status mapping", () => {
  assert.equal(toAnilibertyStatus("PLANNING"), "PLANNED");
  assert.equal(toAnilibertyStatus("CURRENT"), "WATCHING");
  assert.equal(toAnilibertyStatus("COMPLETED"), "WATCHED");
  assert.equal(toAnilibertyStatus("PAUSED"), "POSTPONED");
  assert.equal(toAnilibertyStatus("DROPPED"), "ABANDONED");
  assert.equal(toAnilibertyStatus("REPEATING"), "WATCHING");
});

test("AniLiberty -> canonical status mapping", () => {
  const cases: [AnilibertyCollectionType, CanonicalStatus][] = [
    ["PLANNED", "PLANNING"],
    ["WATCHING", "CURRENT"],
    ["WATCHED", "COMPLETED"],
    ["POSTPONED", "PAUSED"],
    ["ABANDONED", "DROPPED"],
  ];
  for (const [type, status] of cases) assert.equal(fromAnilibertyStatus(type), status);
});

test("every AniLiberty type survives a round trip", () => {
  const types: AnilibertyCollectionType[] = ["PLANNED", "WATCHING", "WATCHED", "POSTPONED", "ABANDONED"];
  for (const t of types) assert.equal(toAnilibertyStatus(fromAnilibertyStatus(t)), t);
});

// --- client (mocked fetch, no network) ----------------------------------------

type Call = { url: string; init: RequestInit };

function fakeClient(responder: (call: Call, n: number) => { status: number; body?: unknown; headers?: Record<string, string> }) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    const r = responder(call, calls.length);
    return new Response(r.body === undefined ? "" : JSON.stringify(r.body), { status: r.status, headers: r.headers });
  }) as typeof fetch;
  const client = createAnilibertyClient({
    baseUrl: async () => "https://api.test.invalid/api/v1/",
    fetch: fetchImpl,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    minIntervalMs: 0,
  });
  return { client, calls, sleeps };
}

test("startOtp posts device_id and maps the OTP", async () => {
  const { client, calls } = fakeClient(() => ({
    status: 200,
    body: { otp: { code: "058701", user_id: null, expired_at: "2030-01-01T00:00:00+00:00" }, remaining_time: 120 },
  }));
  const otp = await client.startOtp("device-1");
  assert.equal(calls[0].url, "https://api.test.invalid/api/v1/accounts/otp/get");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { device_id: "device-1" });
  assert.equal(otp.code, "058701");
  assert.equal(otp.remainingSeconds, 120);
});

test("pollOtp treats 401 (not linked yet) as pending", async () => {
  const { client } = fakeClient(() => ({ status: 401, body: { message: "not linked" } }));
  assert.deepEqual(await client.pollOtp("058701", "device-1"), { status: "pending" });
});

test("pollOtp treats 500 (AniLiberty's answer for an unapproved code) as pending", async () => {
  const { client, calls } = fakeClient(() => ({ status: 500, body: { message: "not approved" } }));
  assert.deepEqual(await client.pollOtp("058701", "device-1"), { status: "pending" });
  assert.equal(calls.length, 1);
});

test("pollOtp returns the token once linked", async () => {
  const { client, calls } = fakeClient(() => ({ status: 200, body: { token: "secret-token" } }));
  assert.deepEqual(await client.pollOtp("058701", "device-1"), { status: "ok", token: "secret-token" });
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { code: 58701, device_id: "device-1" });
});

test("401/403 on an authenticated call throws AnilibertyAuthError without retrying", async () => {
  const { client, calls, sleeps } = fakeClient(() => ({ status: 403 }));
  await assert.rejects(client.getProfile("t"), AnilibertyAuthError);
  assert.equal(calls.length, 1);
  assert.equal(sleeps.length, 0);
});

test("profile keeps only id, login and nickname, and sends the bearer token", async () => {
  const { client, calls } = fakeClient(() => ({
    status: 200,
    body: { id: 42, login: "abc", nickname: "Nick", email: "private@example.com", avatar: {} },
  }));
  const profile = await client.getProfile("tok");
  assert.deepEqual(profile, { id: 42, login: "abc", nickname: "Nick" });
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer tok");
  assert.equal((calls[0].init.headers as Record<string, string>)["User-Agent"], "AniSync");
});

test("retries 429 and 5xx with backoff, then succeeds", async () => {
  const { client, sleeps } = fakeClient((_c, n) => (n < 3 ? { status: 503 } : { status: 200, body: { release_id: 7, score: 9 } }));
  assert.equal(await client.getRating("t", 7), 9);
  assert.deepEqual(sleeps, [1000, 2000]);
});

test("gives up after three retries", async () => {
  const { client, calls } = fakeClient(() => ({ status: 429 }));
  await assert.rejects(client.getRating("t", 7));
  assert.equal(calls.length, 4);
});

test("collection ids drop unknown types and keep anime release ids", async () => {
  const { client } = fakeClient(() => ({
    status: 200,
    body: [
      [1, "WATCHING"],
      [2, "WATCHED"],
      [3, "SOMETHING_NEW"],
    ],
  }));
  assert.deepEqual(await client.getCollectionIds("t"), [
    { releaseId: 1, type: "WATCHING" },
    { releaseId: 2, type: "WATCHED" },
  ]);
});

test("unknown collection types are reported, not silently dropped", async () => {
  const { client } = fakeClient(() => ({
    status: 200,
    body: [
      [1, "WATCHING"],
      [3, "SOMETHING_NEW"],
    ],
  }));
  assert.deepEqual(await client.getCollectionRead("t"), {
    entries: [{ releaseId: 1, type: "WATCHING" }],
    unknownRows: [{ releaseId: 3, rawType: "SOMETHING_NEW" }],
  });
});

test("collection rows that all have unknown types are an error, not an empty list", async () => {
  const { client } = fakeClient(() => ({ status: 200, body: [[3, "SOMETHING_NEW"], [4, "NOPE"]] }));
  await assert.rejects(client.getCollectionRead("t"), /no collection row has a known type/);
  await assert.rejects(client.getCollectionIds("t"), /no collection row has a known type/);
});

test("an empty collection is an empty read, not an error", async () => {
  const { client } = fakeClient(() => ({ status: 200, body: [] }));
  assert.deepEqual(await client.getCollectionRead("t"), { entries: [], unknownRows: [] });
});

test("setRating validates the range before sending", async () => {
  const { client, calls } = fakeClient(() => ({ status: 200, body: { release_id: 1, score: 5 } }));
  await assert.rejects(client.setRating("t", 1, 11), RangeError);
  await assert.rejects(client.setRating("t", 1, 7.5), RangeError);
  assert.equal(calls.length, 0);
  await client.setRating("t", 1, 8);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { score: 8 });
});

test("catalog page requests limit 50 and normalizes nullable ids", async () => {
  const { client, calls } = fakeClient(() => ({
    status: 200,
    body: {
      data: [
        { id: 10, mal: { id: 100 }, shikimori: { id: 100 }, name: { main: "A", english: "a" } },
        { id: 11, mal: { id: null }, shikimori: null, name: null },
      ],
      meta: { pagination: { total_pages: 3 } },
    },
  }));
  const page = await client.getCatalogPage(2);
  assert.match(calls[0].url, /limit=50&page=2&include=id,mal\.id,shikimori\.id,name$/);
  assert.deepEqual(page.releases, [
    { releaseId: 10, malId: 100, shikimoriId: 100, name: "A" },
    { releaseId: 11, malId: null, shikimoriId: null, name: "" },
  ]);
  assert.equal(page.totalPages, 3);
});
