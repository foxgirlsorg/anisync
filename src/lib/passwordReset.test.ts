import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildResetUrl, generateResetToken, hashResetToken } from "@/lib/passwordReset";

test("generated tokens are 32 random bytes, base64url, and differ each time", () => {
  const a = generateResetToken();
  const b = generateResetToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  assert.equal(Buffer.from(a, "base64url").length, 32);
});

test("hash is the hex SHA-256 of the token and never equals the token", () => {
  const token = generateResetToken();
  const hash = hashResetToken(token);
  assert.equal(hash, createHash("sha256").update(token).digest("hex"));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, token);
  assert.ok(!hash.includes(token));
});

test("reset URL uses the base URL without a trailing slash and encodes the token", () => {
  assert.equal(
    buildResetUrl("abc_-X", "https://anisync.example/"),
    "https://anisync.example/reset-password?token=abc_-X"
  );
  assert.equal(buildResetUrl("a+b/c", "http://localhost:3000"), "http://localhost:3000/reset-password?token=a%2Bb%2Fc");
});
