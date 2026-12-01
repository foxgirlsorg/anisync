import { test } from "node:test";
import assert from "node:assert/strict";
import {
  displayNameIssue,
  displayNameSchema,
  emailSchema,
  hasPasswordLogin,
  passwordChangeSchema,
  passwordSchema,
  profileUpdateSchema,
} from "@/lib/accountValidation";

test("displayNameSchema: trims, rejects blank, caps at 40 characters", () => {
  assert.equal(displayNameSchema.parse("  Kaito  "), "Kaito");
  assert.equal(displayNameSchema.safeParse("   ").success, false);
  assert.equal(displayNameSchema.safeParse("").success, false);
  assert.equal(displayNameSchema.parse("a".repeat(40)), "a".repeat(40));
  assert.equal(displayNameSchema.safeParse("a".repeat(41)).success, false);
  // Trimming happens before the length check, so padding does not count.
  assert.equal(displayNameSchema.parse(` ${"a".repeat(40)} `), "a".repeat(40));
});

test("displayNameIssue matches the schema rules", () => {
  assert.equal(displayNameIssue(""), "empty");
  assert.equal(displayNameIssue(" \t "), "empty");
  assert.equal(displayNameIssue("a".repeat(41)), "tooLong");
  assert.equal(displayNameIssue("  ok  "), null);
  assert.equal(displayNameIssue("a".repeat(40)), null);
});

test("emailSchema: trims and requires a valid address", () => {
  assert.equal(emailSchema.parse(" me@example.com "), "me@example.com");
  assert.equal(emailSchema.safeParse("not-an-email").success, false);
  assert.equal(emailSchema.safeParse("").success, false);
});

test("passwordSchema: same minimum as registration (8 characters)", () => {
  assert.equal(passwordSchema.safeParse("1234567").success, false);
  assert.equal(passwordSchema.safeParse("12345678").success, true);
  assert.equal(passwordSchema.parse("  spaces kept  "), "  spaces kept  ");
});

test("profileUpdateSchema: needs at least one field, validates each that is present", () => {
  assert.equal(profileUpdateSchema.safeParse({}).success, false);
  assert.equal(profileUpdateSchema.safeParse({ displayName: "" }).success, false);
  assert.equal(profileUpdateSchema.safeParse({ email: "bad" }).success, false);
  assert.deepEqual(profileUpdateSchema.parse({ displayName: " X " }), { displayName: "X" });
  assert.deepEqual(profileUpdateSchema.parse({ email: "a@b.co" }), { email: "a@b.co" });
});

test("passwordChangeSchema: current password is required only when a password exists", () => {
  const setNew = { newPassword: "longenough" };
  assert.equal(passwordChangeSchema(false).safeParse(setNew).success, true);
  assert.equal(passwordChangeSchema(true).safeParse(setNew).success, false);
  assert.equal(passwordChangeSchema(true).safeParse({ currentPassword: "", newPassword: "longenough" }).success, false);
  assert.equal(
    passwordChangeSchema(true).safeParse({ currentPassword: "old-pass", newPassword: "longenough" }).success,
    true
  );
  assert.equal(passwordChangeSchema(false).safeParse({ newPassword: "short" }).success, false);
});

test("hasPasswordLogin: needs both a password hash and an email", () => {
  assert.equal(hasPasswordLogin({ passwordHash: "$2b$hash", email: "me@example.com" }), true);
  assert.equal(hasPasswordLogin({ passwordHash: "$2b$hash", email: null }), false);
  assert.equal(hasPasswordLogin({ passwordHash: null, email: "me@example.com" }), false);
  assert.equal(hasPasswordLogin({ passwordHash: null, email: null }), false);
});
