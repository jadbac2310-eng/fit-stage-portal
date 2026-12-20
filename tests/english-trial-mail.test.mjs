// 英語のお客さまへの確定メール・前日のメール（2026-12-20 尚樹「英語のお客様には英語で送って」）と、
// トレーナーの住所・電話番号の整え方のテスト。ネット・DB につながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const mail = await jiti.import("../lib/trial-confirm-mail.ts");
const { buildReminderMail } = await jiti.import("../lib/trial-reminder-mail.ts");
const { normalizePostalCode, normalizePhone } = await jiti.import("../lib/member-private.ts");

const at = "2027-01-20T01:00:00.000Z"; // 日本時間 1/20(水) 10:00
const url = "https://portal.example/trial-confirm?t=abc";

test("英語の確定メール：日本語を入れず、料金・規定・ボタンが英語", () => {
  const { subject, body } = mail.buildConfirmMail({
    customerName: "Jane  Smith", scheduledAt: at, onsite: true, onsitePrice: true, englishPrice: true,
    placeText: "Kobe, near Sannomiya", confirmUrl: mail.englishConfirmUrl(url), english: true,
  });
  assert.match(subject, /^\[FIT STAGE\] Your trial session is confirmed \(20 Jan, Kobe, near Sannomiya\)$/);
  assert.match(body, /^Dear Jane Smith,/);
  assert.match(body, /Wednesday 20 January 2027, 10:00–11:00 \(Japan time\)/);
  assert.match(body, /¥11,000 \(tax included\)/);
  assert.match(body, /Free until 9 p\.m\. the day before/);
  assert.match(body, /WhatsApp: https:\/\/wa\.me\/message\/B2WK4OOPDAL7G1/);
  assert.ok(body.includes(`${url}&lang=en`));
  assert.ok(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(body.replace(/[■※―]/g, "")), "日本語の字が残っていない");
});

test("英語の確定メール：店舗は英語の住所、2名の料金", () => {
  const { body } = mail.buildConfirmMail({
    customerName: "Jane", scheduledAt: at, store: mail.STORE_INFO[1], pair: true, english: true,
  });
  assert.match(body, /Studio: FIT STAGE Shonai studio/);
  assert.match(body, /1-2-7 Hinode-cho, Toyonaka/);
  assert.match(body, /¥9,900 for 2 people \(total, tax included\)/);
});

test("日本語の確定メールは今までどおり", () => {
  const { subject, body } = mail.buildConfirmMail({ customerName: "山田 花子", scheduledAt: at, store: mail.STORE_INFO[0] });
  assert.match(subject, /^【FIT STAGE】体験レッスンのご予約確定のお知らせ/);
  assert.match(body, /6,600円（税込）/);
});

test("HTML：英語のボタンの行は ?lang=en のリンクのボタンになる", () => {
  const { body } = mail.buildConfirmMail({ customerName: "Jane", scheduledAt: at, confirmUrl: mail.englishConfirmUrl(url), english: true });
  const html = mail.confirmMailHtml(body, url);
  assert.match(html, /href="https:\/\/portal\.example\/trial-confirm\?t=abc&amp;lang=en"[^>]*>I've checked my booking<\/a>/);
  const ja = mail.confirmMailHtml(mail.buildConfirmMail({ customerName: "山田", scheduledAt: at, confirmUrl: url }).body, url);
  assert.match(ja, />予約を確認しました<\/a>/);
});

test("英語の前日のメール", () => {
  const { subject, body } = buildReminderMail({ customerName: "Jane", scheduledAt: at, onsite: true, onsitePrice: true, englishPrice: true, english: true });
  assert.match(subject, /^\[FIT STAGE\] Your trial session tomorrow \(20 Jan\)$/);
  assert.match(body, /free until 9 p\.m\. today/);
});

test("郵便番号・電話番号を整える", () => {
  assert.equal(normalizePostalCode("５６４００５１"), "564-0051");
  assert.equal(normalizePostalCode("〒564-0051"), "564-0051");
  assert.equal(normalizePhone("０９０ー１２３４ー５６７８"), "090-1234-5678");
});
