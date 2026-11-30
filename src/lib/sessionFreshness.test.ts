import { test } from "node:test";
import assert from "node:assert/strict";
import { isSessionRevoked } from "@/lib/sessionFreshness";

const changed = new Date("2026-06-01T12:00:10.000Z");
const sec = (d: Date) => Math.floor(d.getTime() / 1000);

test("users who never changed their password keep every session", () => {
  assert.equal(isSessionRevoked(sec(changed) - 10_000, null), false);
  assert.equal(isSessionRevoked(undefined, null), false);
});

test("a session issued well before the change is revoked", () => {
  assert.equal(isSessionRevoked(sec(changed) - 60, changed), true);
  assert.equal(isSessionRevoked(sec(changed) - 2, changed), true);
});

test("a session issued at or after the change is kept", () => {
  assert.equal(isSessionRevoked(sec(changed), changed), false);
  assert.equal(isSessionRevoked(sec(changed) + 1, changed), false);
});

test("1s tolerance: a session issued in the same second as the change is not rejected", () => {
  // changed at 12:00:10.000 -> iat 12:00:10 (floored). Also a change at .900 floors iat to .000.
  const lateChange = new Date("2026-06-01T12:00:10.900Z");
  assert.equal(isSessionRevoked(sec(lateChange), lateChange), false);
  // Exactly 1s earlier is still within tolerance; 2s earlier is not.
  assert.equal(isSessionRevoked(sec(changed) - 1, changed), false);
  assert.equal(isSessionRevoked(sec(changed) - 2, changed), true);
});

test("a token without a usable iat is rejected once a change exists", () => {
  assert.equal(isSessionRevoked(undefined, changed), true);
  assert.equal(isSessionRevoked(Number.NaN, changed), true);
});
