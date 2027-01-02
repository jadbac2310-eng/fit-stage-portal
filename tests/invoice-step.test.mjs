import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { invoiceStep } = await createJiti(import.meta.url).import("../lib/invoice-step.ts");

const base = { total: 10000, pay: "unpaid", marked: false, mailed: false };
test("まだ送っていなければ「送る」", () => {
  assert.equal(invoiceStep(base), "send");
  assert.equal(invoiceStep({ ...base, pay: undefined }), "send");
});
test("メールで送った・手で印を付けたら「入金待ち」", () => {
  assert.equal(invoiceStep({ ...base, mailed: true }), "wait");
  assert.equal(invoiceStep({ ...base, marked: true }), "wait");
  assert.equal(invoiceStep({ ...base, marked: true, pay: "partial" }), "wait");
});
test("一部だけの入金で、送っていなければ「送る」のまま", () => {
  assert.equal(invoiceStep({ ...base, pay: "partial" }), "send");
});
test("入金が全部済めば、送っていなくても「終わり」。0円も「終わり」", () => {
  assert.equal(invoiceStep({ ...base, pay: "paid" }), "done");
  assert.equal(invoiceStep({ ...base, total: 0, pay: undefined }), "done");
});
