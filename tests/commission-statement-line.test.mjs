// コミッション明細を LINE で送る文（2026-12-25）。走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { buildStatementLineText, statementPdfPath, mdWeek } = await jiti.import("../lib/commission-statement-line.ts");

test("日付：11/25(水)", () => {
  assert.equal(mdWeek("2026-11-25"), "11/25(水)");
  assert.equal(mdWeek("2027-01-15"), "1/15(金)");
});

test("PDF のパス：その人・その月", () => {
  assert.equal(statementPdfPath("abc", "2026-10"), "/commissions/statement/print/pdf?member=abc&month=2026-10");
});

test("振込の前に送る：これから振り込む書き方・金額・リンク", () => {
  const t = buildStatementLineText({ month: "2026-10", payable: 12345, payDate: "2026-11-25", paid: false, today: "2026-11-20", link: "https://example.test/x" });
  assert.match(t, /10月分のコミッション明細をお送りします。/);
  assert.match(t, /お支払い額：¥12,345/);
  assert.match(t, /お振込み日：11\/25\(水\)/);
  assert.match(t, /11\/25\(水\) に、坂根個人のみずほ銀行口座から直接お振込みします。/);
  assert.doesNotMatch(t, /お振込みしております/);
  assert.ok(t.endsWith("▶ 明細（PDF）を開く\nhttps://example.test/x"));
});

test("振込日・振込のあとに送る：振り込んだ書き方", () => {
  const onDay = buildStatementLineText({ month: "2026-10", payable: 1000, payDate: "2026-11-25", paid: false, today: "2026-11-25", link: "L" });
  assert.match(onDay, /全額でお振込みしております。/);
  const paid = buildStatementLineText({ month: "2026-10", payable: 1000, payDate: "2026-11-25", paid: true, today: "2026-11-20", link: "L" });
  assert.match(paid, /全額でお振込みしております。/);
});

test("年をまたぐ：12月分を1月に送るときは年を付けない。もっと前の年は年を付ける", () => {
  const dec = buildStatementLineText({ month: "2026-12", payable: 1, payDate: "2027-01-25", paid: false, today: "2027-01-20", link: "L" });
  assert.match(dec, /\n12月分のコミッション明細/);
  const old = buildStatementLineText({ month: "2025-11", payable: 1, payDate: "2025-12-25", paid: true, today: "2027-01-20", link: "L" });
  assert.match(old, /2025年11月分のコミッション明細/);
});

test("送れるか：LINE 未連携・通知オフ・ログインなし・送れる", async () => {
  const { statementLineStateOf } = await jiti.import("../lib/commission-statement-line.ts");
  assert.equal(statementLineStateOf({ lineUserId: null, email: "a@example.test", authUserId: "u" }), "noLine");
  assert.equal(statementLineStateOf({ lineUserId: "U1", lineNotify: false, email: "a@example.test", authUserId: "u" }), "noLine");
  assert.equal(statementLineStateOf({ lineUserId: "U1", email: "a@example.test", authUserId: null }), "noLogin");
  assert.equal(statementLineStateOf({ lineUserId: "U1", lineNotify: true, email: "a@example.test", authUserId: "u" }), "ok");
});
