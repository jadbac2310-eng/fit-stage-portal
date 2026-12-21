// メールの受信箱：取ってきたメール（生の形）を画面の形にする所と、「だれに何を送るか」のテスト。
// ネットにつながない。メールは全部作り物（名前・アドレスは example のもの）。走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createJiti } from "jiti";

const require = createRequire(import.meta.url);
const MailComposer = require("nodemailer/lib/mail-composer");
const Encoding = require("encoding-japanese");
const toJis = (str) => Buffer.from(Encoding.convert(Encoding.stringToCode(str), { to: "JIS", from: "UNICODE" }));
const jiti = createJiti(import.meta.url);
const { buildThreads, threadsFor, mailInboxCredentials, ownAddresses, canReuseMailInbox, loadMailInbox, clearMailInboxCache } = await jiti.import("../lib/mail-inbox.ts");

const OWN = ["sample.store@example.com", "info@fitstage.jp"];
let uid = 0;

/** 作り物のメールを、Gmail から取ってきたままの形（RawMail）にする */
async function raw(mail, extra = {}) {
  const source = await new MailComposer(mail).compile().build();
  uid += 1;
  return { uid, labels: [], flags: [], internalDate: new Date(Date.UTC(2026, 11, 1, 0, uid)), size: source.length, source, structureNames: [], ...extra };
}

const SECRET_JA = "見本花子の持病のメモ";
const SECRET_FORM = "見本太郎の電話 000-1111-2222";
const SECRET_NOTICE = "Your one-time security code is 424242";
const SECRET_SENT = "Confirmed for the sample customer at ten";

async function sampleBox() {
  return [
    // 1. 英語のお客様とのやりとり（こちらの返信つき）
    await raw({ from: "Alex Sample <alex.sample@example.com>", to: "info@fitstage.jp", subject: "Personal training in Kobe", messageId: "<a1@example.com>",
      text: "Hello, I am looking for an English-speaking personal trainer who can come to my apartment gym in Kobe. Are weekday mornings available?" },
      { threadId: "100" }),
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "Alex Sample <alex.sample@example.com>", subject: "Re: Personal training in Kobe", inReplyTo: "<a1@example.com>",
      text: "Thank you for your message. Tuesday at ten is available." },
      { threadId: "100", labels: ["\\Sent"] }),
    // 2. 日本語のお客様のメール
    await raw({ from: "見本 花子 <hanako.sample@example.jp>", to: "info@fitstage.jp", subject: "体験レッスンについて",
      text: `はじめまして。体験レッスンを受けたいです。${SECRET_JA}。よろしくお願いいたします。` },
      { threadId: "200" }),
    // 3. HP の体験予約フォームの通知
    await raw({ from: "Formspree <noreply@formspree.io>", to: "info@fitstage.jp", subject: "【体験レッスン予約】FIT STAGE 店舗ページより",
      text: `お名前: 見本 太郎\n${SECRET_FORM}\n希望店舗: 江坂店` },
      { threadId: "300" }),
    // 4. HP の応募フォームの通知
    await raw({ from: "Formspree <noreply@formspree.io>", to: "info@fitstage.jp", subject: "【英語トレーナー応募】FIT STAGE 採用ページより",
      text: "お名前: Jordan Sample\nお住まいの地域: 東京都\n経歴_自己PR: Five years of coaching." },
      { threadId: "400" }),
    // 5. 英語のサービスの知らせ（HTML だけ・List-Unsubscribe つき）
    await raw({ from: "Sample Service <team@sample-service.example>", to: "sample.store@example.com", subject: "Security alert",
      html: `<html><body><p>${SECRET_NOTICE}</p><p>If this was not you, change your password.</p></body></html>`,
      headers: { "List-Unsubscribe": "<mailto:unsubscribe@sample-service.example>" } },
      { threadId: "500" }),
    // 6. こちらから送っただけ
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "Customer Sample <customer.sample@example.com>", subject: "Your trial session is confirmed",
      text: `${SECRET_SENT}. See you at the studio.` },
      { threadId: "600", labels: ["\\Sent"] }),
    // 7. 英語の応募メール（添付つき。添付の中身は画面に出さない）
    await raw({ from: "Jordan Sample <jordan.sample@example.com>", to: "info@fitstage.jp", subject: "Personal trainer position in Tokyo",
      text: "Hello, I would like to apply for the personal trainer position. My resume is attached.",
      attachments: [{ filename: "Jordan_Sample_Resume.pdf", content: Buffer.from("ATTACHMENT-CONTENT-MUST-NOT-APPEAR"), contentType: "application/pdf" }] },
      { threadId: "700", structureNames: ["Jordan_Sample_Resume.pdf"] }),
    // 8. 下書き（出さない）
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "someone.sample@example.com", subject: "Draft reply", text: "This draft must not be listed anywhere." },
      { threadId: "800", flags: ["\\Draft"], labels: ["\\Draft"] }),
  ];
}

test("スレッドにまとまり、見分けが付く（管理者には下書き以外が全部見える）", async () => {
  const threads = await buildThreads(await sampleBox(), OWN);
  assert.equal(threads.length, 7);
  const by = Object.fromEntries(threads.map((t) => [t.id, t]));

  const en = by["t:100"];
  assert.equal(en.messages.length, 2);
  assert.deepEqual(en.messages.map((m) => m.kind), ["human", "outgoing"]);
  assert.equal(en.subject, "Personal training in Kobe");
  assert.equal(en.who, "Alex Sample");
  assert.equal(en.flags.english, true);
  assert.equal(en.flags.replied, true);
  assert.equal(en.flags.staffVisible, true);
  // こちらのメールは、差出人（設定のアドレス）を出さず、宛先を出す
  assert.equal(en.messages[1].fromAddress, "");
  assert.equal(en.messages[1].fromName, "");
  assert.equal(en.messages[1].toLabel, "Alex Sample");

  assert.equal(by["t:200"].flags.staffVisible, false);
  assert.equal(by["t:200"].flags.people, true);
  assert.equal(by["t:300"].messages[0].kind, "hp_form");
  assert.equal(by["t:300"].flags.staffVisible, false);
  assert.equal(by["t:300"].flags.auto, true);
  assert.equal(by["t:400"].messages[0].kind, "recruit_form");
  assert.equal(by["t:400"].flags.staffVisible, true);
  assert.equal(by["t:500"].messages[0].kind, "auto");
  assert.ok(by["t:500"].messages[0].text.includes(SECRET_NOTICE), "HTML だけのメールも文字になる");
  assert.equal(by["t:500"].flags.staffVisible, false);
  assert.equal(by["t:600"].flags.sentOnly, true);
  assert.equal(by["t:600"].who, "Customer Sample");
  assert.equal(by["t:700"].flags.recruit, true);
  assert.deepEqual(by["t:700"].messages[0].attachments, ["Jordan_Sample_Resume.pdf"]);
  assert.equal(by["t:800"], undefined, "下書きは出さない");

  // 新しいスレッドが上
  const times = threads.map((t) => t.lastAt);
  assert.deepEqual(times, [...times].sort().reverse());
  // 管理者はそのまま全部
  assert.equal(threadsFor(threads, true).length, 7);
  // サーバーの中だけで使う印（staffHidden）は、画面に送る形には入らない
  assert.equal(JSON.stringify(threadsFor(threads, true)).includes("staffHidden"), false);
  assert.equal(JSON.stringify(threadsFor(threads, false)).includes("staffHidden"), false);
  // こちらのメールの宛先（recipients。応募者・新規のお客さまの「連絡したか」に使う）も、画面に送る形には入らない
  assert.equal(JSON.stringify(threadsFor(threads, true)).includes('"recipients"'), false);
  assert.equal(threads.some((t) => Object.values(t.recipients).some((a) => a.includes("alex.sample@example.com"))), true);
});

test("同じスレッドに別の人あての「こちらのメール」が混ざっていたら、スタッフにはその1通を出さない", async () => {
  const OTHER = "Booking details for the other sample customer";
  const raws = [
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "Other Sample <other.sample@example.com>", subject: "Your trial session is confirmed", text: `${OTHER}. See you on Friday.` },
      { threadId: "900", labels: ["\\Sent"] }),
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "Alex Sample <alex.sample@example.com>", subject: "Your trial session is confirmed", text: "Your trial session is confirmed for Tuesday at ten." },
      { threadId: "900", labels: ["\\Sent"] }),
    await raw({ from: "Alex Sample <alex.sample@example.com>", to: "info@fitstage.jp", subject: "Re: Your trial session is confirmed", text: "Thank you, see you on Tuesday. Is there parking near the studio?" },
      { threadId: "900" }),
    // 応募フォームの通知（差出人は Formspree。応募者のアドレスは本文と Reply-To にある）と、応募者あての返信
    await raw({ from: "Formspree <noreply@formspree.io>", replyTo: "jordan.sample@example.com", to: "info@fitstage.jp", subject: "【英語トレーナー応募】FIT STAGE 採用ページより", text: "お名前: Jordan Sample\nメールアドレス: jordan.sample@example.com" },
      { threadId: "901" }),
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "jordan.sample@example.com", subject: "Re: 【英語トレーナー応募】FIT STAGE 採用ページより", text: "Thank you for applying. Could we talk online next week?" },
      { threadId: "901", labels: ["\\Sent"] }),
  ];
  const threads = await buildThreads(raws, OWN);
  const admin = threadsFor(threads, true).find((t) => t.id === "t:900");
  assert.equal(admin.messages.length, 3, "管理者には3通とも見える");
  const staff = threadsFor(threads, false);
  const t900 = staff.find((t) => t.id === "t:900");
  assert.deepEqual(t900.messages.map((m) => m.kind), ["outgoing", "human"]);
  assert.equal(JSON.stringify(staff).includes(OTHER), false);
  assert.equal(JSON.stringify(staff).includes("Other Sample"), false);
  const t901 = staff.find((t) => t.id === "t:901");
  assert.deepEqual(t901.messages.map((m) => m.kind), ["recruit_form", "outgoing"], "応募者あての返信は見える");
});

test("スタッフに送るのは、英語の人のメールと応募だけ。ほかのメールは1文字も入らない", async () => {
  const threads = await buildThreads(await sampleBox(), OWN);
  const staff = threadsFor(threads, false);
  assert.deepEqual(staff.map((t) => t.id).sort(), ["t:100", "t:400", "t:700"]);
  const sent = JSON.stringify(staff);
  for (const secret of [SECRET_JA, SECRET_FORM, SECRET_NOTICE, SECRET_SENT, "見本 花子", "hanako.sample", "customer.sample", "Security alert", "体験レッスン", "Draft reply"]) {
    assert.equal(sent.includes(secret), false, `スタッフに送る中身に「${secret}」が入っている`);
  }
  // 添付の中身・こちらの Gmail のアドレスは、管理者に送る中身にも入らない
  const all = JSON.stringify(threadsFor(threads, true));
  assert.equal(all.includes("ATTACHMENT-CONTENT-MUST-NOT-APPEAR"), false);
  assert.equal(all.includes(Buffer.from("ATTACHMENT-CONTENT-MUST-NOT-APPEAR").toString("base64")), false);
  assert.equal(all.includes("sample.store@example.com"), false);
});

test("見分けの印が食い違っていても、スタッフには人のメール・応募フォーム以外が入ったスレッドを送らない", async () => {
  const threads = await buildThreads(await sampleBox(), OWN);
  const broken = threads.map((t) => ({ ...t, flags: { ...t.flags, staffVisible: true } }));
  // 自動のお知らせ（t:500）・お客様のフォーム（t:300）・こちらから送っただけ（t:600）は、印が true でも外れる
  assert.deepEqual(threadsFor(broken, false).map((t) => t.id).sort(), ["t:100", "t:200", "t:400", "t:700"]);
});

test("ISO-2022-JP の日本語のメールも読める（スタッフには見せない）", async () => {
  const subject = "=?ISO-2022-JP?B?" + toJis("体験のご相談").toString("base64") + "?=";
  const body = toJis("こんにちは。体験の日程を相談したいです。\r\n");
  const source = Buffer.concat([
    Buffer.from(`From: Sample Sender <sender.sample@example.jp>\r\nTo: info@fitstage.jp\r\nSubject: ${subject}\r\nMessage-ID: <jis1@example.jp>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=ISO-2022-JP\r\nContent-Transfer-Encoding: 7bit\r\n\r\n`),
    body,
  ]);
  const threads = await buildThreads([{ uid: 9001, labels: [], flags: [], internalDate: new Date(), size: source.length, source, structureNames: [] }], OWN);
  assert.equal(threads[0].subject, "体験のご相談");
  assert.ok(threads[0].messages[0].text.includes("体験の日程を相談したいです"));
  assert.equal(threads[0].flags.staffVisible, false);
});

test("スレッドの番号が無いサーバーでは、返信の関係でまとめる。差出人がこちらなら「こちらのメール」", async () => {
  const a = await raw({ from: "Alex Sample <alex.sample@example.com>", to: "info@fitstage.jp", subject: "Question about sessions", messageId: "<q1@example.com>",
    text: "Hello, could you tell me how long one session is and whether two people can join together?" });
  const b = await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "alex.sample@example.com", subject: "Re: Question about sessions", messageId: "<q2@fitstage.jp>", inReplyTo: "<q1@example.com>", references: "<q1@example.com>",
    text: "One session is sixty minutes, and yes, two people can join." });
  const c = await raw({ from: "Alex Sample <alex.sample@example.com>", to: "info@fitstage.jp", subject: "Re: Question about sessions", messageId: "<q3@example.com>", inReplyTo: "<q2@fitstage.jp>", references: "<q1@example.com> <q2@fitstage.jp>",
    text: "Great, thank you very much. I will book for next week then." });
  const threads = await buildThreads([c, a, b], OWN);
  assert.equal(threads.length, 1);
  assert.deepEqual(threads[0].messages.map((m) => m.kind), ["human", "outgoing", "human"]);
  assert.equal(threads[0].flags.replied, false);
  assert.equal(threads[0].flags.staffVisible, true);
});

test("途中で切れたメール（大きい添付）でも落ちない。添付の名前は BODYSTRUCTURE のものを出す", async () => {
  const full = await new MailComposer({
    from: "Jordan Sample <jordan.sample@example.com>", to: "info@fitstage.jp", subject: "Resume for the trainer position",
    text: "Hello, please find my resume attached. I am applying for the trainer position.",
    attachments: [{ filename: "big.pdf", content: Buffer.alloc(400_000, 65) }],
  }).compile().build();
  const cut = full.subarray(0, 20_000);
  const threads = await buildThreads([{ uid: 9100, labels: [], flags: [], internalDate: new Date(), size: full.length, source: cut, structureNames: ["big.pdf"] }], OWN);
  const m = threads[0].messages[0];
  assert.ok(m.text.includes("please find my resume attached"));
  assert.equal(m.truncated, true);
  assert.deepEqual(m.attachments, ["big.pdf"]);
  assert.ok(m.text.length < 7000);
});

test("ログイン情報は STORE_ のものだけを使う（default の GMAIL_USER には落とさない）", () => {
  assert.equal(mailInboxCredentials({ GMAIL_USER: "other@example.com", GMAIL_APP_PASSWORD: "xxxx" }), null);
  assert.equal(mailInboxCredentials({ STORE_GMAIL_USER: "sample.store@example.com" }), null);
  assert.deepEqual(
    mailInboxCredentials({ STORE_GMAIL_USER: " sample.store@example.com ", STORE_GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" }),
    { user: "sample.store@example.com", pass: "abcdefghijklmnop" },
  );
  assert.deepEqual(ownAddresses("Sample.Store@example.com", { STORE_MAIL_FROM: "info@fitstage.jp" }), ["sample.store@example.com", "info@fitstage.jp"]);
});

test("持っている結果を使うか（90秒・「更新」・続けて押したとき）", () => {
  const now = 1_800_000_000_000;
  const good = (secAgo) => ({ ok: true, fetchedAt: now - secAgo * 1000 });
  const bad = (secAgo) => ({ ok: false, fetchedAt: now - secAgo * 1000 });
  assert.equal(canReuseMailInbox(good(30), now), true, "30秒前の結果は使う");
  assert.equal(canReuseMailInbox(good(91), now), false, "90秒を過ぎたら取り直す");
  assert.equal(canReuseMailInbox(good(30), now, now - 1000), false, "「更新」を押したら取り直す");
  assert.equal(canReuseMailInbox(good(5), now, now - 1000), true, "15秒以内に読んだばかりなら、押しても取り直さない");
  assert.equal(canReuseMailInbox(good(30), now, now - 60_000), true, "前に押した「更新」（結果のほうが新しい）は取り直さない");
  assert.equal(canReuseMailInbox(good(30), now, Number.NaN), true, "数字でない ?r= は無視");
  assert.equal(canReuseMailInbox(good(30), now, now + 3_600_000), true, "未来の ?r= は無視");
  assert.equal(canReuseMailInbox(bad(10), now), true, "つながらなかった結果は15秒だけ使う");
  assert.equal(canReuseMailInbox(bad(16), now), false);
});

test("設定が無ければ、Gmail につながずに「設定がありません」を返す", async () => {
  const keep = { u: process.env.STORE_GMAIL_USER, p: process.env.STORE_GMAIL_APP_PASSWORD };
  delete process.env.STORE_GMAIL_USER;
  delete process.env.STORE_GMAIL_APP_PASSWORD;
  process.env.GMAIL_USER = "other@example.com"; // default のアカウントがあっても使わない
  process.env.GMAIL_APP_PASSWORD = "xxxx";
  try {
    clearMailInboxCache();
    const r = await loadMailInbox();
    assert.equal(r.ok, false);
    assert.equal(r.reason, "not_configured");
  } finally {
    clearMailInboxCache();
    delete process.env.GMAIL_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    if (keep.u !== undefined) process.env.STORE_GMAIL_USER = keep.u;
    if (keep.p !== undefined) process.env.STORE_GMAIL_APP_PASSWORD = keep.p;
  }
});

// 2026-12-21：info@ を転送している ImprovMX が人のメールにも Feedback-ID を付ける。
// それを一斉配信の印と見て、英語の応募者の返信がスタッフに見えなかった。
test("転送サービス（ImprovMX）の Feedback-ID だけなら、人のメールのまま", async () => {
  const mails = [
    await raw({ from: "FIT STAGE <info@fitstage.jp>", to: "andy.sample@example.com", subject: "Online Interview Invitation – Trainer Position in Tokyo (FIT STAGE)",
      text: "Thank you for applying for the trainer position in Tokyo. I'd like to invite you to an online interview." },
      { threadId: "900", labels: ["\\Sent"] }),
    await raw({ from: "andy.sample@example.com", to: "FIT STAGE <info@fitstage.jp>", subject: "Re: Online Interview Invitation – Trainer Position in Tokyo (FIT STAGE)",
      text: "Hi Samuel,\n\n3:00pm on Wednesday works for me. Thank you. I will look out for the link on the day.\n\nBest,\nAndy",
      headers: { "Feedback-ID": "forward-822883:cust-fitstage.jp:orig-example.com:improvmx", "X-Forwarding-Service": "ImprovMX v3.0.0" } },
      { threadId: "900" }),
    // 一斉配信の Feedback-ID（転送の印ではないもの）は、今までどおり自動のお知らせ
    await raw({ from: "Sample News <hello@sample-news.example>", to: "info@fitstage.jp", subject: "Weekly news",
      text: "This week in fitness: ten tips for a better morning routine and more stories.",
      headers: { "Feedback-ID": "campaign-42:sample-news:newsletter" } },
      { threadId: "901" }),
  ];
  const threads = await buildThreads(mails, OWN);
  const andy = threads.find((t) => t.id === "t:900");
  assert.equal(andy.messages.find((m) => m.kind !== "outgoing").kind, "human");
  assert.equal(andy.flags.staffVisible, true);
  const staff = threadsFor(threads, false);
  assert.ok(staff.some((t) => t.id === "t:900"), "スタッフにアンディさんのスレッドが見える");
  assert.ok(!staff.some((t) => t.id === "t:901"), "一斉配信はスタッフに見せない");
  assert.equal(threads.find((t) => t.id === "t:901").messages[0].kind, "auto");
});

test("受付の担当（サム・野口）は、自動のお知らせが入っていないスレッドを全部見る（日本語の人のメールも）", async () => {
  const threads = await buildThreads(await sampleBox(), OWN);
  const rec = threadsFor(threads, "reception");
  const admin = threadsFor(threads, true);
  const staff = threadsFor(threads, false);
  // 自動のお知らせを含むスレッドは出ない
  const autoIds = threads.filter((t) => t.messages.some((m) => m.kind === "auto")).map((t) => t.id);
  assert.ok(autoIds.length > 0);
  for (const id of autoIds) assert.equal(rec.some((t) => t.id === id), false);
  // スタッフに見えるものは、受付の担当にも見える
  for (const s of staff) assert.ok(rec.some((t) => t.id === s.id), s.id);
  // 管理者より多くはならない・サーバーの印は外れている
  assert.ok(rec.length <= admin.length);
  assert.ok(rec.length > staff.length);
  assert.equal(JSON.stringify(rec).includes("staffHidden"), false);
  assert.equal(JSON.stringify(rec).includes('"recipients"'), false);
});
