import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPlaceholders } from "@/lib/emailPlaceholders";

const VALUES = { name: "Ada", link: "https://anisync.example/reset?token=abc", appName: "AniSync", expiresIn: "1 hour" };

test("known placeholders are replaced", () => {
  assert.equal(
    applyPlaceholders("Hi {name}, open {link} in {appName} within {expiresIn}.", VALUES),
    "Hi Ada, open https://anisync.example/reset?token=abc in AniSync within 1 hour."
  );
});

test("unknown and malformed tokens stay as written", () => {
  assert.equal(applyPlaceholders("{unknown} {name } {} {1x} {name}", VALUES), "{unknown} {name } {} {1x} Ada");
});

test("substituted values are not scanned again", () => {
  const values = { name: "{link}", link: "https://example.test/x" };
  assert.equal(applyPlaceholders("Hello {name}", values), "Hello {link}");
});

test("values containing replacement patterns are inserted literally", () => {
  assert.equal(applyPlaceholders("[{name}]", { name: "$& $1 $$" }), "[$& $1 $$]");
});

test("template with no placeholders is returned unchanged", () => {
  assert.equal(applyPlaceholders("Plain text, no tokens.", VALUES), "Plain text, no tokens.");
});
