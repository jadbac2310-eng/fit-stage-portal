import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const { invoiceSendDayOfMonth, isValidInvoiceSendDay } = await jiti.import("../lib/customers-types.ts");
const { defaultDueDate } = await jiti.import("../lib/invoices.ts");

test("送付日：ふつうの日は、月に無ければ末日", () => {
  assert.equal(invoiceSendDayOfMonth(2, 31), 2);
  assert.equal(invoiceSendDayOfMonth(31, 28), 28);
});
test("送付日：月末の3日前は、31日の月は28日・30日の月は27日・2月は25日", () => {
  assert.equal(invoiceSendDayOfMonth(-3, 31), 28);
  assert.equal(invoiceSendDayOfMonth(-3, 30), 27);
  assert.equal(invoiceSendDayOfMonth(-3, 28), 25);
});
test("送付日：受ける値は 1〜31 と -1〜-7 だけ", () => {
  for (const n of [1, 31, -1, -3, -7]) assert.equal(isValidInvoiceSendDay(n), true, String(n));
  for (const n of [0, 32, -8, 1.5, NaN]) assert.equal(isValidInvoiceSendDay(n), false, String(n));
});
test("支払期限：当月末払いは、その月の末日", () => {
  assert.equal(defaultDueDate("2026-12", { paymentDueMonth: "same" }), "2026-12-31");
  assert.equal(defaultDueDate("2027-01", { paymentDueMonth: "same" }), "2027-01-31");
  assert.equal(defaultDueDate("2027-02", { paymentDueMonth: "same" }), "2027-02-28");
});
