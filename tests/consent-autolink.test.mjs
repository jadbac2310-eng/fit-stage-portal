// 同意・カウンセリングシートを体験に自動でつなぐときの見分け（計算だけ。番号・アドレスは作り物）。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const M = await jiti.import("../lib/consent-autolink-match.ts");

const cands = [
  { trialId: "t1", who: "main", customerId: "c1", phone: "090-1111-2222", email: "a@example.com" },
  { trialId: "t2", who: "main", customerId: "c2", phone: "08033334444", email: null },
  { trialId: "t2", who: "pair", customerId: "c3", phone: null, email: "pair@example.com" },
];

test("電話番号が同じ人がちょうど1人ならつなぐ（ハイフン・+81 は無視）", () => {
  assert.equal(M.pickAutoLinkTarget({ phoneNumber: "+81 90 1111 2222" }, cands)?.trialId, "t1");
  assert.equal(M.pickAutoLinkTarget({ phoneNumber: "080-3333-4444" }, cands)?.customerId, "c2");
});

test("メールが同じ人（大文字小文字は無視）。2人目にもつなげる", () => {
  const hit = M.pickAutoLinkTarget({ email: "PAIR@example.com" }, cands);
  assert.equal(hit?.trialId, "t2");
  assert.equal(hit?.who, "pair");
});

test("当たらない・2人以上に当たる・電話もメールも無いときはつながない", () => {
  assert.equal(M.pickAutoLinkTarget({ phoneNumber: "070-0000-0000" }, cands), null);
  assert.equal(M.pickAutoLinkTarget({ phoneNumber: "090-1111-2222", email: "pair@example.com" }, cands), null);
  assert.equal(M.pickAutoLinkTarget({}, cands), null);
  // 短すぎる番号は比べない
  assert.equal(M.pickAutoLinkTarget({ phoneNumber: "1111" }, [{ trialId: "x", who: "main", customerId: "x", phone: "1111" }]), null);
});
