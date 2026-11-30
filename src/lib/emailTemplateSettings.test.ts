import { test } from "node:test";
import assert from "node:assert/strict";
import { templateSettingKey } from "@/lib/emailTemplateSettings";

test("template setting keys follow email_tpl_<kind>_<locale>_<field>", () => {
  assert.equal(templateSettingKey("passwordReset", "en", "subject"), "email_tpl_passwordReset_en_subject");
  assert.equal(templateSettingKey("passwordReset", "ru", "body"), "email_tpl_passwordReset_ru_body");
});

test("keys differ for every kind, locale and field", () => {
  const keys = new Set<string>();
  for (const locale of ["en", "ru"] as const) {
    for (const field of ["subject", "body"] as const) {
      keys.add(templateSettingKey("passwordReset", locale, field));
    }
  }
  assert.equal(keys.size, 4);
});
