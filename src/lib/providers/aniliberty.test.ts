import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AnilibertyAuthError,
  createAnilibertyClient,
  fromAnilibertyStatus,
  highestWatchedOrdinalByRelease,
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

// --- progress (watched episodes) ----------------------------------------------

test("highest watched ordinal per release ignores unwatched rows, duplicates and fractional specials", () => {
  const map = highestWatchedOrdinalByRelease([
    { releaseId: 1, ordinal: 3, isWatched: true },
    { releaseId: 1, ordinal: 3, isWatched: true },
    { releaseId: 1, ordinal: 1, isWatched: true },
    { releaseId: 1, ordinal: 9, isWatched: false },
    { releaseId: 2, ordinal: 12.5, isWatched: true },
    { releaseId: 2, ordinal: 4, isWatched: true },
    { releaseId: 3, ordinal: 6, isWatched: false },
  ]);
  assert.equal(map.get(1), 3);
  assert.equal(map.get(2), 12);
  assert.equal(map.has(3), false);
});

test("watch history is read page by page, watched rows only, and reduced to the highest episode", async () => {
  const pages = [
    {
      data: [
        { is_watched: true, release_episode: { ordinal: 1, release: { id: 7 } } },
        { is_watched: true, release_episode: { ordinal: 2, release: { id: 7 } } },
      ],
      meta: { pagination: { total_pages: 2 } },
    },
    {
      data: [
        { is_watched: true, release_episode: { ordinal: 5, release: { id: 7 } } },
        { is_watched: true, release_episode: { ordinal: 1, release: { id: 8 } } },
        { is_watched: true, release_episode: null },
      ],
      meta: { pagination: { total_pages: 2 } },
    },
  ];
  const { client, calls } = fakeClient((_c, n) => ({ status: 200, body: pages[n - 1] }));
  const map = await client.getWatchedHistory("t");
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/accounts\/users\/me\/views\/history\?page=1&limit=50&f%5Bstatus%5D=watched/);
  assert.match(calls[1].url, /page=2/);
  assert.deepEqual([...map.entries()], [
    [7, 5],
    [8, 1],
  ]);
});

test("watch history stops on an empty page when the total is not given", async () => {
  const { client, calls } = fakeClient((_c, n) => ({
    status: 200,
    body: n === 1 ? { data: [{ is_watched: true, release_episode: { ordinal: 3, release: { id: 9 } } }] } : { data: [] },
  }));
  assert.deepEqual([...(await client.getWatchedHistory("t")).entries()], [[9, 3]]);
  assert.equal(calls.length, 1);
});

test("a watch history longer than the page cap is an error, not a partial map", async () => {
  const { client } = fakeClient(() => ({
    status: 200,
    body: { data: Array.from({ length: 50 }, () => ({ is_watched: true, release_episode: { ordinal: 1, release: { id: 1 } } })) },
  }));
  await assert.rejects(client.getWatchedHistory("t"), /longer than 200 pages/);
});

test("release episodes are read with the uuid and ordinal include list", async () => {
  const { client, calls } = fakeClient(() => ({
    status: 200,
    body: { id: 7, episodes: [{ id: "uuid-1", ordinal: 1 }, { id: "uuid-2", ordinal: 12.5 }] },
  }));
  assert.deepEqual(await client.getReleaseEpisodes("t", 7), [
    { id: "uuid-1", ordinal: 1 },
    { id: "uuid-2", ordinal: 12.5 },
  ]);
  assert.match(calls[0].url, /\/anime\/releases\/7\?include=episodes\.id,episodes\.ordinal$/);
});

test("a release response without an episodes list is an error, not an empty list", async () => {
  const { client } = fakeClient(() => ({ status: 200, body: { id: 7 } }));
  await assert.rejects(client.getReleaseEpisodes("t", 7), /unexpected response shape/);
});

test("watched episode ids come from the timecodes tuples, keeping only watched ones", async () => {
  const { client, calls } = fakeClient(() => ({
    status: 200,
    body: [
      ["uuid-1", 0, true],
      ["uuid-2", 120.5, false],
      ["uuid-3", 0, true],
    ],
  }));
  assert.deepEqual([...(await client.getWatchedEpisodeIds("t"))].sort(), ["uuid-1", "uuid-3"]);
  assert.equal(calls[0].init.method, "GET");
});

test("markEpisodesWatched posts watched timecodes in batches of 100 and never un-watches", async () => {
  const ids = Array.from({ length: 250 }, (_, i) => `ep-${i}`);
  const { client, calls } = fakeClient(() => ({ status: 200, body: [] }));
  await client.markEpisodesWatched("t", ids);
  assert.deepEqual(
    calls.map((c) => c.init.method),
    ["POST", "POST", "POST"]
  );
  const sizes = calls.map((c) => (JSON.parse(String(c.init.body)) as unknown[]).length);
  assert.deepEqual(sizes, [100, 100, 50]);
  const first = JSON.parse(String(calls[0].init.body))[0];
  assert.deepEqual(first, { time: 0, is_watched: true, release_episode_id: "ep-0" });
  assert.ok(calls.every((c) => c.init.method !== "DELETE"));
});

test("markEpisodesWatched with nothing to mark sends no request", async () => {
  const { client, calls } = fakeClient(() => ({ status: 200, body: [] }));
  await client.markEpisodesWatched("t", []);
  assert.equal(calls.length, 0);
});
