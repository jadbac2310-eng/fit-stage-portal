// 料金が HP と同じかのテスト（2026-12-18 尚樹「HPとポータルの料金はそろってる？」）。ネット・DB につながない。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const C = await jiti.import("../lib/commissions.ts");
const T = await jiti.import("../lib/trial-confirm-mail.ts");
const M = await jiti.import("../lib/session-pass-menus.ts");

const ctx = { customers: [{ id: "ja" }, { id: "en", englishPriceFrom: "2026-12-18" }], lessonFees: { "都度": 9900 }, members: [] };
const lesson = (customerId, deliveryMode, course = "都度") =>
  ({ id: "x", customerId, deliveryMode, course, scheduledAt: "2026-12-20T03:00:00Z", status: "completed" });

test("オンラインは日本語 5,500円・英語 6,600円（HP の /service/online/・/en/online/）", () => {
  assert.equal(C.resolveLessonFee(lesson("ja", "online"), ctx), 5500);
  assert.equal(C.resolveLessonFee(lesson("en", "online"), ctx), 6600);
  assert.equal(C.resolveLessonFee(lesson("ja", "store", "オンラインパーソナル"), ctx), 5500);
  // この回だけの金額が入っていれば、そちらが先
  assert.equal(C.resolveLessonFee({ ...lesson("ja", "online"), amount: 4000 }, ctx), 4000);
});

test("出張・店舗の単発は今までどおり（英語の出張は 11,000円）", () => {
  assert.equal(C.resolveLessonFee(lesson("ja", "onsite"), ctx), 9900);
  assert.equal(C.resolveLessonFee(lesson("en", "onsite"), ctx), 11000);
  assert.equal(C.resolveLessonFee(lesson("ja", "store"), ctx), 9900);
});

test("体験の確定メールの料金：英語の出張は 11,000円／2名 15,000円", () => {
  const base = { customerName: "テスト", scheduledAt: "2026-12-20T03:00:00Z", placeText: "自宅", onsite: true, onsitePrice: true };
  const line = (o) => T.buildConfirmMail({ ...base, ...o }).body.split("\n").find((l) => /円（税込/.test(l));
  assert.equal(line({}), "9,900円（税込）");
  assert.equal(line({ englishPrice: true }), "11,000円（税込）");
  assert.equal(line({ englishPrice: true, pair: true }), "15,000円（税込・2名合計）");
});

test("回数券のボタンに英語の出張（HP の /en/price/ と同じ）", () => {
  const en = M.PASS_MENUS.filter((m) => m.group === "outcall_en");
  assert.deepEqual(en.map((m) => m.prices.map((p) => p.amount)), [[84800, 164800, 320000], [116000, 225600, 435200]]);
});
