import { test } from "node:test";
import assert from "node:assert/strict";
import { knownOAuthErrorCode, OAUTH_ERROR_CODES } from "@/lib/oauthErrors";

test("known codes pass through unchanged, including the Logto ones", () => {
  for (const code of OAUTH_ERROR_CODES) assert.equal(knownOAuthErrorCode(code), code);
  assert.equal(knownOAuthErrorCode("registrationClosed"), "registrationClosed");
  assert.equal(knownOAuthErrorCode("emailConflict"), "emailConflict");
});

test("unknown, empty or missing codes fall back to generic and never echo raw input", () => {
  assert.equal(knownOAuthErrorCode("<script>"), "generic");
  assert.equal(knownOAuthErrorCode("login_required"), "generic");
  assert.equal(knownOAuthErrorCode(""), "generic");
  assert.equal(knownOAuthErrorCode(null), "generic");
  assert.equal(knownOAuthErrorCode(undefined), "generic");
});
