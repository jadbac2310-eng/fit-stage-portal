// 領収書の番号と入力の確かめ（2026-12-22）。走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { receiptNumber, parseReceiptInput, jstToday, jaDate } = await jiti.import("../lib/receipts-types.ts");

test("番号：体験は T・実施日は日本時間・id の先頭6文字", () => {
  assert.equal(receiptNumber("trial", "392c7855-174f-4cee", "2026-12-22T12:00:00Z"), "T-20261222-392C78");
  // 日本時間では翌日になる時刻
  assert.equal(receiptNumber("lesson", "abcdef12-0000", "2026-12-22T16:30:00Z"), "L-20261223-ABCDEF");
});

test("入力：空欄の宛名・金額は初期値・おかしい値は null", () => {
  const fb = { amount: 13500, purpose: "健康増進プログラム利用料（出張）" };
  const ok = parseReceiptInput({ to: "", suffix: "様", amount: "", purpose: "", method: "PayPay", issued: "2026-12-22" }, fb);
  assert.deepEqual(ok, { to: "", suffix: "様", amount: 13500, purpose: fb.purpose, method: "PayPay", issued: "2026-12-22" });
  assert.equal(parseReceiptInput({ amount: "13,500" }, fb)?.amount, 13500);
  assert.equal(parseReceiptInput({ amount: "-1" }, fb), null);
  assert.equal(parseReceiptInput({ amount: "12.5" }, fb), null);
  assert.equal(parseReceiptInput({ suffix: "殿" }, fb), null);
  assert.equal(parseReceiptInput({ method: "ビットコイン" }, fb), null);
  assert.equal(parseReceiptInput({ issued: "2026/12/22" }, fb), null);
  assert.equal(parseReceiptInput({ to: "あ".repeat(61) }, fb), null);
});

test("日付の表記", () => {
  assert.equal(jstToday(new Date("2026-12-22T16:00:00Z")), "2026-12-23");
  assert.equal(jaDate("2026-12-03"), "2026年12月3日");
});

test("作れる人：管理者と野口さんだけ", async () => {
  const { canIssueReceipt } = await jiti.import("../lib/receipt-access.ts");
  assert.equal(canIssueReceipt({ id: "x", isAdmin: true }), true);
  assert.equal(canIssueReceipt({ id: "f8f24131-e149-47bb-99d1-cff42d8f9640" }), true);
  assert.equal(canIssueReceipt({ id: "cf37ac25-d239-4173-9a99-d9b4791dd483" }), false); // サム
  assert.equal(canIssueReceipt(null), false);
});
