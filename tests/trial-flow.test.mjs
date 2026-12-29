// 体験までの流れ（2026-12-29 尚樹「どこから来たとしても一つにまとまって、その一連の流れで管理できるように」）。ネット・DB につながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { buildTrialFlowRows, isFlowTarget, buildFlowMonths, flowMonthKey, flowSince, buildFlowDone, sumFlowMonths } = await jiti.import("../lib/trial-flow.ts");

const NOW = Date.parse("2026-12-29T09:00:00Z");
const day = 86400_000;
const FORM_NOTE = "希望店舗: 庄内店\n利用人数: 1名\nお悩み・目的: ダイエット\n運動習慣: なし";
const trial = (o = {}) => ({
  id: "t1", customerId: "c1", customerName: "山田 太郎", scheduledAt: new Date(NOW + 2 * day).toISOString(),
  status: "scheduled", contracted: null, ...o,
});
const ctx = (o = {}) => ({ now: NOW, customers: { c1: { email: "a@example.com" } }, consents: [], mailSent: {}, confirmed: {}, ...o });
const one = (t, c) => buildTrialFlowRows([t], c)[0];

test("HP の体験予約フォームから来た人：目的と同意は済み → 次は確定メール", () => {
  const r = one(trial({ note: FORM_NOTE }), ctx({ consents: [{ customerId: "c1", fullName: "山田太郎" }] }));
  assert.equal(r.fromForm, true);
  assert.equal(r.wishOnly, true);
  assert.equal(r.intake, true);
  assert.equal(r.consent, true);
  assert.equal(r.next, "mail");
  assert.equal(r.ours, true);
});

test("電話・LINE で日程だけ決まった人：目的も同意もまだ → カウンセリングシート", () => {
  const r = one(trial({ createdById: "m1", note: "電話で予約" }), ctx());
  assert.equal(r.fromForm, false);
  assert.equal(r.next, "sheet");
});

test("カウンセリングシートが届いた人：目的と同意が済みになり、次は確定メール", () => {
  const r = one(trial({ createdById: "m1" }), ctx({ consents: [{ customerId: "c1", fullName: "山田 太郎", counseling: "目的: ダイエット" }] }));
  assert.equal(r.intake, true);
  assert.equal(r.consent, true);
  assert.equal(r.next, "mail");
});

test("目的は聞いてある（備考に申込内容がある）のに同意がまだ → 同意のリンク", () => {
  const r = one(trial({ createdById: "m1", note: FORM_NOTE }), ctx());
  assert.equal(r.next, "consent");
});

test("同意ボタンだけ届いていて、顧客とつながっていない記録は、名前（空白を無視）で合わせる", () => {
  const r = one(trial({ createdById: "m1" }), ctx({ consents: [{ fullName: "山田　太郎" }] }));
  assert.equal(r.consent, true);
  assert.equal(r.intake, false);
  assert.equal(r.next, "mail");
});

test("確定メールを送った → お客さまの確認待ち。押されたら準備完了", () => {
  const c = ctx({ consents: [{ customerId: "c1", fullName: "x" }], mailSent: { t1: { at: "2026-12-29T08:00:00Z" } } });
  const waiting = one(trial({ note: FORM_NOTE }), c);
  assert.equal(waiting.next, "wait_confirm");
  assert.equal(waiting.ours, false);
  assert.equal(waiting.wishOnly, false);
  const ready = one(trial({ note: FORM_NOTE }), { ...c, confirmed: { t1: "now" } });
  assert.equal(ready.next, "ready");
  assert.equal(ready.ours, false);
});

test("確認のあとで日時を変えた → 確定メールを送り直す", () => {
  const r = one(trial({ note: FORM_NOTE }), ctx({
    consents: [{ customerId: "c1", fullName: "x" }], mailSent: { t1: { at: "2026-12-28T08:00:00Z" } }, confirmed: { t1: "stale" },
  }));
  assert.equal(r.mail, "resend");
  assert.equal(r.next, "remail");
});

test("メールアドレスが無い人 → LINE・電話で伝える", () => {
  const r = one(trial({ note: FORM_NOTE }), ctx({ customers: { c1: { email: "" } }, consents: [{ customerId: "c1", fullName: "x" }] }));
  assert.equal(r.next, "tell");
});

test("体験が終わったのに結果が無い → 契約結果を入れる。結果が入った・取り消した・古い体験は出さない", () => {
  const past = trial({ scheduledAt: new Date(NOW - 2 * day).toISOString() });
  assert.equal(one(past, ctx()).next, "result");
  assert.equal(isFlowTarget({ ...past, contracted: true }, NOW), false);
  assert.equal(isFlowTarget({ ...past, contracted: false }, NOW), false);
  assert.equal(isFlowTarget(trial({ status: "cancelled" }), NOW), false);
  assert.equal(isFlowTarget(trial({ scheduledAt: new Date(NOW - 20 * day).toISOString() }), NOW), false);
});

test("日時の近い順に並ぶ", () => {
  const rows = buildTrialFlowRows([
    trial({ id: "b", scheduledAt: new Date(NOW + 5 * day).toISOString() }),
    trial({ id: "a", scheduledAt: new Date(NOW + 1 * day).toISOString() }),
  ], ctx());
  assert.deepEqual(rows.map((r) => r.id), ["a", "b"]);
});

test("月ごとの数：これから・結果待ち・結果ずみ（成約）。取り消しは数えない。今月は0件でも出る", () => {
  const months = buildFlowMonths([
    trial({ id: "a", scheduledAt: "2026-12-05T02:00:00Z", contracted: true, status: "completed" }),
    trial({ id: "b", scheduledAt: "2026-12-10T02:00:00Z", contracted: false, status: "completed" }),
    trial({ id: "c", scheduledAt: "2026-12-22T12:00:00Z" }),
    trial({ id: "d", scheduledAt: "2026-12-31T01:00:00Z" }),
    trial({ id: "e", scheduledAt: "2027-01-05T09:30:00Z" }),
    trial({ id: "f", scheduledAt: "2027-01-06T09:30:00Z", status: "cancelled" }),
  ], NOW);
  assert.deepEqual(months, [
    { key: "2026-12", upcoming: 1, waiting: 1, done: 2, signed: 1, lost: 1, total: 4 },
    { key: "2027-01", upcoming: 1, waiting: 0, done: 0, signed: 0, lost: 0, total: 1 },
  ]);
  assert.deepEqual(sumFlowMonths(months), { upcoming: 2, waiting: 1, done: 2, signed: 1, lost: 1, total: 5 });
  assert.deepEqual(buildFlowMonths([], NOW), [{ key: "2026-12", upcoming: 0, waiting: 0, done: 0, signed: 0, lost: 0, total: 0 }]);
});

test("月は日本時間で分ける。読み始めは、14日前が入っている月の1日（日本時間）", () => {
  assert.equal(flowMonthKey("2026-12-31T15:30:00Z"), "2027-01"); // 日本時間 1/1 0:30
  assert.equal(flowMonthKey("2026-12-31T14:30:00Z"), "2026-12");
  assert.equal(new Date(flowSince(NOW)).toISOString(), "2026-11-30T15:00:00.000Z"); // 12/1 0:00 JST
  assert.equal(new Date(flowSince(Date.parse("2027-01-05T00:00:00Z"))).toISOString(), "2026-11-30T15:00:00.000Z");
  // 月の1日から読むので、14日より前の「結果がまだ」の体験も出す
  const old = trial({ scheduledAt: "2026-12-03T02:00:00Z" });
  assert.equal(isFlowTarget(old, NOW), false);
  assert.equal(isFlowTarget(old, NOW, flowSince(NOW)), true);
});

test("結果が出た体験：成約・見送りだけを新しい順に。取り消し・結果がまだの体験は入れない", () => {
  const d = buildFlowDone([
    trial({ id: "a", scheduledAt: "2026-12-05T02:00:00Z", contracted: true, status: "completed" }),
    trial({ id: "b", scheduledAt: "2026-12-10T02:00:00Z", contracted: false, status: "completed" }),
    trial({ id: "c", scheduledAt: "2026-12-22T12:00:00Z" }),
    trial({ id: "d", scheduledAt: "2026-12-12T02:00:00Z", contracted: true, status: "cancelled" }),
  ]);
  assert.deepEqual(d.map((x) => [x.id, x.signed]), [["b", false], ["a", true]]);
});
