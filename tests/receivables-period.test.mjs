// 入金の画面の数え方を、請求書と同じ期間にそろえた確かめ（2026-12-25）。走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { buildReceivables } = await jiti.import("../lib/payments.ts");

const lesson = (id, customerId, date) => ({ id, customerId, customerName: "", course: "都度", status: "completed", scheduledAt: `${date}T10:00:00+09:00`, amount: 9900 });

test("20日締めのお客さまは 11/21〜12/20 を12月分、12/21 以降は1月分。締日なしは暦の月", () => {
  const customers = [
    { id: "a", fullName: "A", billingCutoffDay: 20 },
    { id: "a2", fullName: "A2", billingToCustomerId: "a" }, // まとめ先の締日に合わせる
    { id: "b", fullName: "B" },
  ];
  const lessons = [
    lesson("l1", "a", "2026-11-25"), lesson("l2", "a", "2026-12-02"), lesson("l3", "a", "2026-12-25"),
    lesson("l4", "a2", "2026-12-21"), lesson("l5", "b", "2026-11-25"), lesson("l6", "b", "2026-12-25"),
  ];
  const ids = (month) => buildReceivables(month, { customers, passes: [], plans: [], lessons, trialLessons: [], payments: [] }).map((r) => r.sourceId).sort();
  assert.deepEqual(ids("2026-12"), ["l1", "l2", "l6"]);
  assert.deepEqual(ids("2027-01"), ["l3", "l4"]);
  assert.deepEqual(ids("2026-11"), ["l5"]);
});
