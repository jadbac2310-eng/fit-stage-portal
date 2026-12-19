// 新しいお客さまの歩合のテスト（2026-12-19 尚樹「今日以降登録のお客さんは全部45%」）。ネット・DB につながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const C = await jiti.import("../lib/commissions.ts");

const ctx = {
  customers: [
    { id: "old", createdAt: "2026-12-18T14:59:00Z" }, // 12/18 23:59 JST
    { id: "new", createdAt: "2026-12-18T15:00:00Z" }, // 12/19 0:00 JST
  ],
  lessonFees: { "都度": 9900 },
  members: [{ id: "sam", name: "サム" }, { id: "sumida", name: "住田", rate: 45 },
    { id: "trainee", name: "研修", trainingPay: 3000, trainingFrom: "2026-12-01" }],
};
const lesson = (customerId, deliveryMode = "onsite", memo = {}) =>
  ({ id: "x", customerId, deliveryMode, course: "都度", scheduledAt: "2026-12-20T03:00:00Z", status: "completed", ...memo });

test("12/19 より前に登録したお客さまは今までどおり 50%・オンライン 80%", () => {
  assert.equal(C.resolveLessonTrainerPay("sam", lesson("old"), ctx).amount, 4950);
  assert.equal(C.resolveLessonTrainerPay("sam", lesson("old", "online"), ctx).amount, 4400);
});

test("12/19 以降に登録したお客さまは、今いる人が担当しても 45%・オンライン 70%", () => {
  assert.equal(C.resolveLessonTrainerPay("sam", lesson("new"), ctx).amount, 4455);
  assert.equal(C.resolveLessonTrainerPay("sam", lesson("new", "online"), ctx).amount, 3850);
  assert.equal(C.resolveTrainerRate("sam", "new", ctx), 0.45);
  assert.equal(C.resolveLessonTrainerRate("sam", lesson("new", "online"), ctx), 0.7);
});

test("体験も、新しいお客さまは 45%", () => {
  assert.equal(C.resolveTrainerPay("sam", "new", 9900, ctx, "2026-12-20T03:00:00Z").amount, 4455);
  assert.equal(C.resolveTrainerPay("sam", "old", 9900, ctx, "2026-12-20T03:00:00Z").amount, 4950);
});

test("研修中は研修の額、お客さまごとの決まりはそちらが先", () => {
  assert.equal(C.resolveLessonTrainerPay("trainee", lesson("new"), ctx).amount, 3000);
  assert.equal(C.resolveLessonTrainerPay("trainee", lesson("new", "online"), ctx).amount, 2000);
  const c2 = { ...ctx, trainerRates: [{ memberId: "sam", customerId: "new", rate: 50 }] };
  assert.equal(C.resolveLessonTrainerPay("sam", lesson("new"), c2).amount, 4950);
  assert.equal(C.resolveLessonTrainerPay("sumida", lesson("old"), ctx).amount, 4455);
});
