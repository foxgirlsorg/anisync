import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDeleteUser, checkDemoteUser } from "@/lib/adminUserGuards";

const base = { actorId: "admin1", targetId: "other", targetIsAdmin: false, adminCount: 2 };

test("delete: a regular user can be deleted", () => {
  assert.deepEqual(checkDeleteUser(base), { ok: true });
});

test("delete: an admin cannot delete themselves, even with other admins present", () => {
  const r = checkDeleteUser({ ...base, targetId: "admin1", targetIsAdmin: true, adminCount: 3 });
  assert.deepEqual(r, { ok: false, code: "cannotDeleteSelf", status: 403 });
});

test("delete: the last remaining admin cannot be deleted", () => {
  const r = checkDeleteUser({ ...base, targetIsAdmin: true, adminCount: 1 });
  assert.deepEqual(r, { ok: false, code: "lastAdmin", status: 409 });
});

test("delete: an admin can be deleted when another admin remains", () => {
  assert.deepEqual(checkDeleteUser({ ...base, targetIsAdmin: true, adminCount: 2 }), { ok: true });
});

test("delete: self check takes precedence over the last-admin check", () => {
  const r = checkDeleteUser({ actorId: "a", targetId: "a", targetIsAdmin: true, adminCount: 1 });
  assert.deepEqual(r, { ok: false, code: "cannotDeleteSelf", status: 403 });
});

test("demote: a non-admin target is always allowed, even when the count is low", () => {
  assert.deepEqual(checkDemoteUser({ ...base, adminCount: 1 }), { ok: true });
});

test("demote: an admin cannot demote themselves", () => {
  const r = checkDemoteUser({ ...base, targetId: "admin1", targetIsAdmin: true, adminCount: 2 });
  assert.deepEqual(r, { ok: false, code: "cannotDemoteSelf", status: 403 });
});

test("demote: the last remaining admin cannot be demoted", () => {
  const r = checkDemoteUser({ ...base, targetIsAdmin: true, adminCount: 1 });
  assert.deepEqual(r, { ok: false, code: "lastAdmin", status: 409 });
});

test("demote: an admin can be demoted when another admin remains", () => {
  assert.deepEqual(checkDemoteUser({ ...base, targetIsAdmin: true, adminCount: 2 }), { ok: true });
});
