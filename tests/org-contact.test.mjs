// 組織図の連絡先（2027-01-02）。LINE の入力のそろえ方と、押したときのリンク。作り物の ID・番号だけ。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { normalizeLineContact, lineHref, dialNumber } = await jiti.import("../lib/org-contact-types.ts");

test("LINE の ID とリンク", () => {
  assert.equal(normalizeLineContact(" sample.id_1 "), "sample.id_1");
  assert.equal(normalizeLineContact("ID：ｓａｍｐｌｅ１"), "sample1");
  assert.equal(normalizeLineContact("line.me/ti/p/AbC123"), "https://line.me/ti/p/AbC123");
  assert.equal(lineHref("sample1"), "https://line.me/ti/p/~sample1");
  assert.equal(lineHref("@sample"), "https://line.me/R/ti/p/%40sample");
  assert.equal(lineHref("https://line.me/ti/p/AbC123"), "https://line.me/ti/p/AbC123");
});

test("LINE でないリンク・変な文字は通さない", () => {
  for (const v of ["https://example.com/x", "javascript:alert(1)", "https://line.me.example.com/a", "http://evil.test/line.me", "日本語の名前", ""]) {
    assert.equal(normalizeLineContact(v), undefined, v);
    assert.equal(lineHref(v), undefined, v);
  }
});

test("電話の番号", () => {
  assert.equal(dialNumber("090-0000-0000"), "09000000000");
  assert.equal(dialNumber("+81 90-0000-0000"), "+819000000000");
  assert.equal(dialNumber("123"), undefined);
});

test("連絡先は、管理者と受付の担当にだけ渡す", () => {
  const page = readFileSync(new URL("../app/(dashboard)/org/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const canEdit = canReception\(me\);\s*\n\s*const contacts = canEdit \? await getOrgContacts\(members\) : undefined;/);
  const lib = readFileSync(new URL("../lib/org-contact.ts", import.meta.url), "utf8");
  assert.doesNotMatch(lib, /select\([^)]*(address|postal_code|bank_)/);
});
