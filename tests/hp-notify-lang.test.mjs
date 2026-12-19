// HP から届くお客さまの知らせを、言語で分けるテスト（2026-12-19 尚樹「外人の通知はサムに、日本人の通知はあゆみに」）。ネット・DB につながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { hpNotifyTargets } = await jiti.import("../lib/line-notify.ts");

const base = { lineUserId: "U", lineNotify: true };
const members = [
  { ...base, id: "owner", isAdmin: true },
  { ...base, id: "noguchi", isAdmin: false, notifyCustomer: true },
  { ...base, id: "sam", isAdmin: false, notifyRecruit: true, notifyCustomerEn: true },
  { ...base, id: "other", isAdmin: false },
];
const ids = (arr) => arr.map((m) => m.id).sort();

test("日本語のお客さまの知らせは、管理者と野口へ", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV")), ["noguchi", "owner"]);
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "ja")), ["noguchi", "owner"]);
});

test("英語のお客さまの知らせは、管理者とサムへ（野口には行かない）", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "en")), ["owner", "sam"]);
});

test("トレーナー応募は、言語に関係なく管理者とサムへ", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "recruit", "X_UNUSED_ENV")), ["owner", "sam"]);
});
