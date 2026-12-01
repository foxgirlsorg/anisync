import { test } from "node:test";
import assert from "node:assert/strict";
import { importableDisplayName } from "@/lib/displayName";

test("importableDisplayName: blank displayName takes the external username", () => {
  assert.equal(importableDisplayName(null, { externalUserId: "42", externalUsername: "Kaito" }), "Kaito");
  assert.equal(importableDisplayName("   ", { externalUserId: "42", externalUsername: " Kaito " }), "Kaito");
});

test("importableDisplayName: an existing displayName is never overwritten", () => {
  assert.equal(importableDisplayName("Mine", { externalUserId: "42", externalUsername: "Kaito" }), null);
});

test("importableDisplayName: missing or id-only usernames are skipped", () => {
  assert.equal(importableDisplayName(null, { externalUserId: "42", externalUsername: "" }), null);
  assert.equal(importableDisplayName(null, { externalUserId: "42", externalUsername: null }), null);
  assert.equal(importableDisplayName(null, { externalUserId: "42", externalUsername: "42" }), null);
});
