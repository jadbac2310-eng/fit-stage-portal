// 領収書の番号・入力・支払い方法の確かめ（2026-12-22）。走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { receiptNumber, parseReceiptInput, receiptMethodFromPayment, jstToday, jaDate, jaMonth, isYm } = await jiti.import("../lib/receipts-types.ts");

test("番号：入金は P＋受け取った日、まとめた領収書は G＋年月。同じものは同じ番号", () => {
  assert.equal(receiptNumber("payment", "392c7855-174f-4cee", "2026-12-22"), "P-20261222-392C78");
  assert.equal(receiptNumber("group", "abcdef12-0000", "2026-12"), "G-202612-ABCDEF");
});

test("支払い方法：入金管理の書き方 → 領収書の書き方", () => {
  assert.equal(receiptMethodFromPayment("振込"), "銀行振込");
  assert.equal(receiptMethodFromPayment("現金"), "現金");
  assert.equal(receiptMethodFromPayment("カード（タッチ 2.5%）"), "クレジットカード");
  assert.equal(receiptMethodFromPayment("PayPay（3.25%）"), "PayPay");
  assert.equal(receiptMethodFromPayment("その他"), "");
  assert.equal(receiptMethodFromPayment(undefined), "");
});

test("入力：空欄は初期値・おかしい値は null", () => {
  const fb = { amount: 13500, purpose: "健康増進プログラム利用料（体験）", method: "PayPay", issued: "2026-12-22", suffix: "様" };
  assert.deepEqual(parseReceiptInput({}, fb), { to: "", suffix: "様", amount: 13500, purpose: fb.purpose, method: "PayPay", issued: "2026-12-22" });
  assert.equal(parseReceiptInput({ amount: "13,500" }, fb)?.amount, 13500);
  assert.equal(parseReceiptInput({ amount: "-1" }, fb), null);
  assert.equal(parseReceiptInput({ amount: "12.5" }, fb), null);
  assert.equal(parseReceiptInput({ suffix: "殿" }, fb), null);
  assert.equal(parseReceiptInput({ method: "ビットコイン" }, fb), null);
  assert.equal(parseReceiptInput({ issued: "2026/12/22" }, fb), null);
  assert.equal(parseReceiptInput({ to: "あ".repeat(61) }, fb), null);
  assert.equal(parseReceiptInput({ method: "" }, fb)?.method, "");
});

test("日付の表記", () => {
  assert.equal(jstToday(new Date("2026-12-22T16:00:00Z")), "2026-12-23");
  assert.equal(jaDate("2026-12-03"), "2026年12月3日");
  assert.equal(jaMonth("2026-12"), "2026年12月分");
  assert.equal(isYm("2026-12"), true);
  assert.equal(isYm("2026-13"), false);
});

test("作れる人：管理者と野口さんだけ", async () => {
  const { canIssueReceipt } = await jiti.import("../lib/receipt-access.ts");
  assert.equal(canIssueReceipt({ id: "x", isAdmin: true }), true);
  assert.equal(canIssueReceipt({ id: "f8f24131-e149-47bb-99d1-cff42d8f9640" }), true);
  assert.equal(canIssueReceipt({ id: "cf37ac25-d239-4173-9a99-d9b4791dd483" }), false); // サム
  assert.equal(canIssueReceipt(null), false);
});
