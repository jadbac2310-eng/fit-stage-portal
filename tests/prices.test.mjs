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

// 2026-12-20 尚樹「オンライン70%はもう全員に。全員45%に」→ 2027-01-01 のレッスンから。サムは英語のお客さまの5%
const SAM = "cf37ac25-d239-4173-9a99-d9b4791dd483";
const rctx = {
  customers: [{ id: "ja", customerType: "individual" }, { id: "en", customerType: "individual", englishPriceFrom: "2027-03-01" }, { id: "kei", customerType: "corporate" }],
  lessonFees: { "都度": 9900 }, sessionPasses: [], customerPlans: [],
  members: [{ id: "luke", name: "ルーク" }, { id: SAM, name: "サム" }, { id: "sugi", name: "杉元" }],
  trainerRates: [{ memberId: "sugi", customerId: "kei", rate: 60, fixedAmount: 5400 }],
};
const at = (customerId, scheduledAt, deliveryMode = "onsite", trainer = "luke") =>
  ({ id: `${customerId}-${scheduledAt}`, customerId, customerName: customerId, deliveryMode, course: "都度", scheduledAt, status: "completed", trainerMemberId: trainer, amount: 10000 });

test("12月までのレッスンは今までどおり（対面50%・オンライン80%）", () => {
  assert.equal(C.resolveLessonTrainerPay("luke", at("ja", "2026-12-31T05:00:00Z"), rctx).amount, 5000);
  assert.equal(C.resolveLessonTrainerPay("luke", at("ja", "2026-12-31T05:00:00Z", "online"), rctx).amount, 8000);
});

test("2027-01-01（日本時間）からは全員 対面45%・オンライン70%", () => {
  assert.equal(C.resolveLessonTrainerPay("luke", at("ja", "2026-12-31T15:00:00Z"), rctx).amount, 4500);
  assert.equal(C.resolveLessonTrainerPay("luke", at("ja", "2027-01-05T05:00:00Z", "online"), rctx).amount, 7000);
  assert.equal(C.resolveLessonTrainerRate("luke", at("ja", "2027-01-05T05:00:00Z"), rctx), 0.45);
});

test("お客さまごとの決まり（固定額・率）はそのまま先", () => {
  assert.equal(C.resolveLessonTrainerPay("sugi", at("kei", "2027-01-05T05:00:00Z", "onsite", "sugi"), rctx).amount, 5400);
});

test("1月からは営業の10%は付けない。サムの5%は、サム本人の英語のお客さまの回に付く（2026-12-30 尚樹）", () => {
  const jan = [at("en", "2027-01-05T05:00:00Z", "onsite", "luke"), at("en", "2027-01-06T05:00:00Z", "onsite", SAM)];
  // 本人の回が1本だけなので、付くのは統括の月の手当（1万円）だけ。
  // jan[0] の担当 "luke" はグローバルチームの一覧の id ではないので、英語のお客さまでも付かない。営業の10%も付かない
  const samEntry = C.buildSalesEntries(jan, [], "2027-01", rctx).find((e) => e.memberId === SAM);
  assert.deepEqual(samEntry?.lessons.map((l) => l.kind), ["allowance"]);
  // 本人が月4本に届かない月は手当なし（2026-12-30 尚樹）。4本あれば、英語のお客さまの回の分が付く
  const four = [6, 7, 8, 9].map((d) => at("en", `2027-01-0${d}T05:00:00Z`, "onsite", SAM));
  assert.deepEqual(C.buildSalesEntries(four, [], "2027-01", rctx).find((e) => e.memberId === SAM)?.lessons.map((l) => l.kind), ["lead", "lead", "lead", "lead", "allowance"]);
  // サム本人が教えた出張の回は、Dakin さん以外のお客さまなら 45%（2026-12-23 尚樹「ダキンだけ 65%」）
  assert.equal(C.resolveLessonTrainerPay(SAM, jan[1], rctx).amount, 4500);
});

test("一緒に受ける方が入っている出張の体験は、備考に2名と書いていなくても2名の料金（2026-12-23）", () => {
  const ctx = { lessonFees: {}, customers: [] };
  const base = { course: null, amount: undefined, deliveryMode: "onsite", createdAt: "2026-12-21T00:00:00Z", scheduledAt: "2026-12-22T12:00:00Z", note: "" };
  assert.equal(C.resolveTrialFee({ ...base }, ctx), 9900);
  assert.equal(C.resolveTrialFee({ ...base, pairCustomerId: "p1" }, ctx), 13500);
});
