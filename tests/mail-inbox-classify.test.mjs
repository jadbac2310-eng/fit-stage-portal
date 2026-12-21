// メールの受信箱の「見分け」のテスト（ネットにつながない。メールは全部作り物）。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

// lib/ の TypeScript をそのまま読む（scripts/seo-brief.mts と同じやり方）
const jiti = createJiti(import.meta.url);
const {
  classifyMessage, classifyThread, hpFormKind, isAutoMail, isAutoSender, isMostlyEnglish, looksLikeApplication,
  stripQuotedText, htmlToPlainText, tidyBody, baseSubject, maskAddress, snippetOf, isForwarderFeedbackId,
} = await jiti.import("../lib/mail-inbox-classify.ts");

/** 作り物のメール */
const mail = (over = {}) => ({
  outgoing: false, fromAddress: "alex.sample@example.com", subject: "", text: "", headers: {}, attachmentNames: [], ...over,
});
/** 1通ずつ見分けて、スレッドの見分けを出す */
const thread = (...mails) => classifyThread(mails.map((m, i) => ({ ...classifyMessage(m), at: i + 1 })));

const EN_CUSTOMER = mail({
  subject: "Personal training in Kobe",
  text: "Hello,\n\nI live in Kobe and I am looking for an English-speaking personal trainer who can come to my apartment gym.\nAre weekday mornings available?\n\nThanks,\nAlex",
});
const JA_CUSTOMER = mail({
  fromAddress: "hanako.sample@example.jp",
  subject: "体験レッスンについて",
  text: "はじめまして。体験レッスンを受けたいのですが、来週の平日の夜は空いていますか。\nよろしくお願いいたします。\n見本 花子",
});
const OUR_REPLY = mail({ outgoing: true, fromAddress: "info@fitstage.jp", subject: "Re: Personal training in Kobe", text: "Thank you for your message. We have slots on Tuesday." });

// ─── 1通の見分け ───────────────────────────────────────

test("英語のお客様のメールは、人のメール・英語", () => {
  assert.deepEqual(classifyMessage(EN_CUSTOMER), { kind: "human", english: true, recruit: false });
});

test("日本語のお客様のメールは、人のメール・英語ではない", () => {
  assert.deepEqual(classifyMessage(JA_CUSTOMER), { kind: "human", english: false, recruit: false });
});

test("英語のサービス通知（List-Unsubscribe つき）は自動のお知らせ", () => {
  const m = mail({
    fromAddress: "hello@some-saas.example", subject: "Your weekly summary is ready",
    text: "Here is what happened in your workspace this week. Open the dashboard to see more.",
    headers: { listUnsubscribe: true },
  });
  assert.equal(classifyMessage(m).kind, "auto");
});

test("noreply からの英語の請求は自動のお知らせ", () => {
  const m = mail({
    fromAddress: "noreply@billing-sample.example", subject: "Your invoice for December",
    text: "Thanks for your payment. Your invoice is attached. Amount due: 0.",
  });
  assert.equal(classifyMessage(m).kind, "auto");
});

test("自動のお知らせの見分け（差出人）", () => {
  for (const a of [
    "noreply@example.com", "no-reply@example.com", "no_reply@example.com", "donotreply@example.com", "do-not-reply@example.com",
    "notification@example.com", "notifications@example.com", "calendar-notification@example.com", "shop-noreply@example.com",
    "mailer-daemon@example.com", "MAILER-DAEMON@example.com", "postmaster@example.com", "bounces+123@example.com",
    "billing@example.com", "security@example.com", "account-security@example.com", "newsletter@example.com", "alerts@example.com",
    "someone@accounts.google.com", "team@vercel.com", "support@stripe.com", "noreply@formspree.io", "", "not-an-address",
  ]) assert.equal(isAutoSender(a), true, a);
  for (const a of ["alex.sample@example.com", "info@sample-company.example", "hanako@example.jp", "t.autobahn@example.com", "newsome@example.com"]) {
    assert.equal(isAutoSender(a), false, a);
  }
});

test("自動のお知らせの見分け（ヘッダー）", () => {
  const base = { fromAddress: "team@sample-company.example" };
  assert.equal(isAutoMail({ ...base, headers: {} }), false);
  assert.equal(isAutoMail({ ...base, headers: { listUnsubscribe: true } }), true);
  assert.equal(isAutoMail({ ...base, headers: { listId: true } }), true);
  assert.equal(isAutoMail({ ...base, headers: { feedbackId: true } }), true);
  assert.equal(isAutoMail({ ...base, headers: { autoReply: true } }), true);
  for (const p of ["bulk", "list", "junk", "Bulk"]) assert.equal(isAutoMail({ ...base, headers: { precedence: p } }), true, p);
  assert.equal(isAutoMail({ ...base, headers: { precedence: "first-class" } }), false);
  assert.equal(isAutoMail({ ...base, headers: { autoSubmitted: "auto-generated" } }), true);
  assert.equal(isAutoMail({ ...base, headers: { autoSubmitted: "auto-replied" } }), true);
  assert.equal(isAutoMail({ ...base, headers: { autoSubmitted: "no" } }), false);
});

test("英語の自動返信（不在の知らせ）は自動のお知らせ", () => {
  const m = mail({ subject: "Automatic reply: Personal training", text: "I am out of the office until Monday and will reply when I am back.", headers: { autoSubmitted: "auto-replied" } });
  assert.equal(classifyMessage(m).kind, "auto");
});

// ─── HP のフォームの通知 ───────────────────────────────

const FORM = (subject, text = "お名前: 見本 太郎\nメールアドレス: taro.sample@example.jp\n電話番号: 000-0000-0000") =>
  mail({ fromAddress: "noreply@formspree.io", subject, text });

test("HP の応募フォームの通知（3つの件名）は、応募フォームの通知", () => {
  for (const s of [
    "【トレーナー応募（業務委託）】FIT STAGE 採用ページより",
    "【英語トレーナー応募】FIT STAGE 採用ページより",
    "【英語トレーナー応募・英語フォーム】FIT STAGE 採用ページより",
  ]) {
    assert.equal(hpFormKind(FORM(s)), "recruit", s);
    assert.deepEqual(classifyMessage(FORM(s)), { kind: "recruit_form", english: false, recruit: true }, s);
  }
});

test("HP のほかのフォームの通知（体験予約・入会・同意・お問い合わせ）は、お客様のフォーム", () => {
  for (const s of [
    "【体験レッスン予約】FIT STAGE 店舗ページより",
    "【体験レッスン予約】FIT STAGE 出張",
    "【入会お申し込み】FIT STAGE 店舗",
    "【入会お申し込み】FIT STAGE 出張",
    "【入会お申し込み・英語フォーム】FIT STAGE 出張",
    "【入会お申し込み・英語フォーム】FIT STAGE 店舗",
    "【確認事項への同意】FIT STAGE",
    "【確認事項への同意】FIT STAGE（英語）",
    "New submission from contact", // お問い合わせフォーム（件名を決めていない）
  ]) {
    assert.equal(hpFormKind(FORM(s)), "customer", s);
    assert.equal(classifyMessage(FORM(s)).kind, "hp_form", s);
  }
});

test("フォームの通知は、差出人が変わっても（別の自動の送信元でも）件名で見分ける", () => {
  const other = (subject) => mail({ fromAddress: "notify@forms-sample.example", subject, text: "name: Sample" });
  assert.equal(classifyMessage(other("【体験レッスン予約】FIT STAGE 店舗ページより")).kind, "hp_form");
  assert.equal(classifyMessage(other("【英語トレーナー応募】FIT STAGE 採用ページより")).kind, "recruit_form");
  // 自動の送信元に見えない差出人でも、件名が印で始まれば同じ
  const plain = (subject) => mail({ fromAddress: "forms@sample-relay.example", subject, text: "name: Sample" });
  assert.equal(classifyMessage(plain("【入会お申し込み】FIT STAGE 店舗")).kind, "hp_form");
  assert.equal(classifyMessage(plain("【トレーナー応募（業務委託）】FIT STAGE 採用ページより")).kind, "recruit_form");
});

test("英語で書かれた入会フォームの通知でも、お客様のフォーム（英語のメールにはしない）", () => {
  const m = FORM("【入会お申し込み・英語フォーム】FIT STAGE 出張", "Name: Alex Sample\nPhone: 000-0000-0000\nAddress: Sample street 1, Kobe\nHealth: none");
  assert.deepEqual(classifyMessage(m), { kind: "hp_form", english: false, recruit: false });
});

// ─── 英語かどうか ─────────────────────────────────────

test("日本語と英語が混ざったメールは、英語ではない", () => {
  const m = mail({
    subject: "Trial lesson / 体験レッスン",
    text: "Hello, I would like to book a trial lesson next week.\nこんにちは。来週、体験レッスンを受けたいです。平日の夜を希望します。",
  });
  assert.equal(classifyMessage(m).english, false);
});

test("短すぎるメール・文字の無いメールは、英語としない", () => {
  assert.equal(isMostlyEnglish("Hi", "ok"), false);
  assert.equal(isMostlyEnglish("", ""), false);
  assert.equal(isMostlyEnglish("", "https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), false);
});

test("英語のメールに日本語の名前が少しあるだけなら英語", () => {
  assert.equal(isMostlyEnglish("Question about pricing", "Hello, could you tell me how much a ninety minute session costs for two people in Kyoto?\nBest regards,\nAlex (見本)"), true);
});

test("韓国語・中国語など、アルファベット以外の文字のメールは英語としない", () => {
  assert.equal(isMostlyEnglish("문의", "안녕하세요. 개인 트레이닝에 대해 문의드립니다. 가격을 알려주세요."), false);
  assert.equal(isMostlyEnglish("咨询", "你好，我想了解私人教练的价格和时间安排，谢谢。"), false);
});

test("こちらの日本語の返信を引用していても、本人が書いた所が英語なら英語", () => {
  const text = [
    "Tuesday at 10 works for me. See you then, and thank you for the quick reply!",
    "",
    "On Mon, Dec 7, 2026 at 9:00 AM FIT STAGE <info@fitstage.jp> wrote:",
    "> ご連絡ありがとうございます。火曜日の10時はいかがでしょうか。",
    "> よろしくお願いいたします。",
  ].join("\n");
  assert.equal(isMostlyEnglish("Re: Personal training in Kobe", text), true);
  assert.equal(stripQuotedText(text).includes("ご連絡"), false);
  // Gmail の日本語の引用の書き出し
  const ja = "Sounds good, thank you so much for arranging this.\n\n2026年12月7日(月) 9:00 FIT STAGE <info@fitstage.jp>:\nご連絡ありがとうございます。";
  assert.equal(isMostlyEnglish("Re: Trial", ja), true);
});

// ─── 応募かどうか ─────────────────────────────────────

test("英語の応募メールは、英語・応募", () => {
  const m = mail({
    subject: "Personal trainer position in Tokyo",
    text: "Hello,\nI saw your page and I would like to apply for the personal trainer position. My resume is attached.\nKind regards,\nJordan Sample",
    attachmentNames: ["Jordan_Sample_Resume.pdf"],
  });
  assert.deepEqual(classifyMessage(m), { kind: "human", english: true, recruit: true });
});

test("日本語の応募メールは、応募（英語ではない）", () => {
  const m = mail({
    fromAddress: "jiro.sample@example.jp", subject: "パーソナルトレーナーの求人について",
    text: "はじめまして。ホームページの募集を拝見し、トレーナーとして応募したくご連絡しました。履歴書を添付いたします。\n見本 次郎",
  });
  assert.deepEqual(classifyMessage(m), { kind: "human", english: false, recruit: true });
});

test("応募の見分け（言葉・添付のファイル名）", () => {
  const yes = [
    { subject: "Job application", text: "" },
    { subject: "Application - Personal Trainer", text: "" },
    { subject: "Hello", text: "Please find my CV attached." },
    { subject: "Hello", text: "I am interested in working with you as a personal trainer in Osaka." },
    { subject: "Hello", text: "Are you hiring coaches at the moment?" },
    { subject: "Re: 【英語トレーナー応募】FIT STAGE 採用ページより", text: "ありがとうございます。面談は来週でお願いします。" },
    { subject: "ご連絡", text: "職務経歴書をお送りします。" },
    { subject: "Hello", text: "See attached.", attachmentNames: ["cv_sample.pdf"] },
    { subject: "こんにちは", text: "添付をご確認ください。", attachmentNames: ["履歴書_見本.pdf"] },
  ];
  for (const f of yes) assert.equal(looksLikeApplication(f), true, JSON.stringify(f));
  const no = [
    { subject: "Membership application", text: "I filled in the form for my membership." },
    { subject: "Personal training in Kobe", text: "I am looking for a trainer who can come to my home." },
    { subject: "キャンペーンについて", text: "先日のキャンペーンに応募しました。当選の連絡はいつですか。" },
    { subject: "体験レッスン", text: "体験レッスンを受けたいです。" },
    { subject: "ご相談", text: "マラソンにエントリーしたので、トレーナーの方に走り方を相談したいです。" },
    { subject: "モニターの件", text: "モニター募集に応募しました。トレーナーの方の指名はできますか。" },
    { subject: "Hello", text: "See attached.", attachmentNames: ["receipt.pdf", "discovery.png"] },
  ];
  for (const f of no) assert.equal(looksLikeApplication(f), false, JSON.stringify(f));
});

// ─── スレッドの見分け（スタッフに見せるか） ───────────

test("スタッフに見えるのは「英語の人のメール」と「応募」だけ", () => {
  const cases = [
    ["英語のお客様のメール", [EN_CUSTOMER], true],
    ["日本語のお客様のメール", [JA_CUSTOMER], false],
    ["英語のサービス通知（List-Unsubscribe）", [mail({ fromAddress: "hello@some-saas.example", subject: "Your weekly summary is ready", text: "Here is what happened in your workspace this week.", headers: { listUnsubscribe: true } })], false],
    ["noreply からの英語の請求", [mail({ fromAddress: "noreply@billing-sample.example", subject: "Your invoice for December", text: "Thanks for your payment. Your invoice is attached." })], false],
    ["HP の応募フォームの通知", [FORM("【英語トレーナー応募】FIT STAGE 採用ページより")], true],
    ["HP の応募フォームの通知（業務委託）", [FORM("【トレーナー応募（業務委託）】FIT STAGE 採用ページより")], true],
    ["体験予約フォームの通知", [FORM("【体験レッスン予約】FIT STAGE 店舗ページより")], false],
    ["入会フォームの通知（英語フォーム）", [FORM("【入会お申し込み・英語フォーム】FIT STAGE 出張", "Name: Alex Sample\nAddress: Sample street 1")], false],
    ["同意の通知", [FORM("【確認事項への同意】FIT STAGE")], false],
    ["お問い合わせフォームの通知", [FORM("New submission from contact", "name: Alex Sample\nmessage: Hello, I have a question about your service in Kyoto.")], false],
    ["英語の応募メール", [mail({ subject: "Personal trainer position", text: "I would like to apply for the personal trainer position. My resume is attached." })], true],
    ["日本語の応募メール", [mail({ subject: "トレーナー募集の件", text: "トレーナーの募集に応募したく、ご連絡しました。" })], true],
    ["こちらから送っただけのスレッド", [mail({ outgoing: true, fromAddress: "info@fitstage.jp", subject: "Your trial session is confirmed", text: "Your trial session is confirmed for Tuesday at 10." })], false],
    ["日本語と英語が混ざったメール", [mail({ subject: "Trial lesson / 体験レッスン", text: "Hello, I would like to book a trial lesson.\nこんにちは。体験レッスンを受けたいです。平日の夜を希望します。" })], false],
  ];
  for (const [name, mails, expected] of cases) assert.equal(thread(...mails).staffVisible, expected, name);
});

test("英語のお客様とのやりとり（こちらの返信つき）は、スタッフに見える・返信済み", () => {
  const f = thread(EN_CUSTOMER, OUR_REPLY);
  assert.equal(f.staffVisible, true);
  assert.equal(f.english, true);
  assert.equal(f.replied, true);
  assert.equal(f.sentOnly, false);
  // そのあと、お客様からもう1通届いたら「返信済み」ではなくなる
  assert.equal(thread(EN_CUSTOMER, OUR_REPLY, EN_CUSTOMER).replied, false);
});

test("こちらから送っただけのスレッドは、だれのメールでもない（スタッフに見せない）", () => {
  const f = thread(OUR_REPLY, OUR_REPLY);
  assert.deepEqual(
    { sentOnly: f.sentOnly, people: f.people, english: f.english, recruit: f.recruit, auto: f.auto, replied: f.replied, staffVisible: f.staffVisible },
    { sentOnly: true, people: false, english: false, recruit: false, auto: false, replied: false, staffVisible: false },
  );
});

test("英語の人のメールに、日本語の人のメールが1通でも混ざったスレッドは見せない", () => {
  assert.equal(thread(EN_CUSTOMER, JA_CUSTOMER).staffVisible, false);
  assert.equal(thread(JA_CUSTOMER, OUR_REPLY, EN_CUSTOMER).staffVisible, false);
});

test("英語の人のメールに、自動のお知らせ・お客様のフォームが混ざったスレッドは見せない", () => {
  const bounce = mail({ fromAddress: "mailer-daemon@example.com", subject: "Delivery Status Notification (Failure)", text: "Your message could not be delivered to the recipient." });
  assert.equal(thread(EN_CUSTOMER, OUR_REPLY, bounce).staffVisible, false);
  // 体験予約の通知に返信して、英語のお客様が返してきたスレッド（通知にお客様の個人情報が入っている）
  const reply = mail({ subject: "Re: 【体験レッスン予約】FIT STAGE 店舗ページより", text: "Thank you, Tuesday at ten is perfect for me. See you at the studio then." });
  const f = thread(FORM("【体験レッスン予約】FIT STAGE 店舗ページより"), OUR_REPLY, reply);
  assert.equal(f.hpForm, true);
  assert.equal(f.staffVisible, false);
});

test("応募フォームの通知から続くやりとり（応募者の日本語の返信）は、応募として見える", () => {
  const reply = mail({ fromAddress: "jiro.sample@example.jp", subject: "Re: 【トレーナー応募（業務委託）】FIT STAGE 採用ページより", text: "ご連絡ありがとうございます。面談は来週の火曜日でお願いいたします。" });
  const f = thread(FORM("【トレーナー応募（業務委託）】FIT STAGE 採用ページより"), OUR_REPLY, reply);
  assert.equal(f.recruit, true);
  assert.equal(f.english, false);
  assert.equal(f.staffVisible, true);
});

test("自動のお知らせだけのスレッドは「自動のお知らせ」。人のメールがあれば違う", () => {
  const notice = mail({ fromAddress: "noreply@billing-sample.example", subject: "Receipt", text: "Thanks for your payment." });
  assert.equal(thread(notice).auto, true);
  assert.equal(thread(FORM("【体験レッスン予約】FIT STAGE 店舗ページより")).auto, true);
  assert.equal(thread(EN_CUSTOMER).auto, false);
  assert.equal(thread(FORM("【英語トレーナー応募】FIT STAGE 採用ページより")).auto, false);
});

// ─── 文字の整え ───────────────────────────────────────

test("HTML だけのメールから文字を取り出す", () => {
  const t = htmlToPlainText("<html><head><style>p{color:red}</style><title>x</title></head><body><p>Hello&nbsp;Alex &amp; team</p><div>Line&#33;<br>Next &lt;here&gt;</div><script>alert(1)</script></body></html>");
  assert.equal(tidyBody(t).text, "Hello Alex & team\nLine!\nNext <here>");
});

test("本文は長すぎたら切る・空行を詰める", () => {
  assert.deepEqual(tidyBody("a\r\n\r\n\r\n\r\nb  \n"), { text: "a\n\nb", truncated: false });
  const long = tidyBody("x".repeat(7000));
  assert.equal(long.text.length, 6000);
  assert.equal(long.truncated, true);
});

test("件名の Re: を落とす・アドレスを伏せる・最初の1〜2行", () => {
  assert.equal(baseSubject("Re: RE: Fwd: Hello"), "Hello");
  assert.equal(baseSubject("返信: 転送: こんにちは"), "こんにちは");
  assert.equal(maskAddress("sample.account@gmail.com"), "sa•••@gmail.com");
  assert.equal(maskAddress("x"), "•••");
  assert.equal(snippetOf("Hello there.\n\n> quoted line\nSecond line."), "Hello there. Second line.");
});

test("転送サービスの Feedback-ID の見分け", () => {
  assert.equal(isForwarderFeedbackId("forward-822883:cust-fitstage.jp:orig-gmail.com:improvmx"), true);
  assert.equal(isForwarderFeedbackId(" forward-1:cust-x:orig-y:improvmx "), true);
  assert.equal(isForwarderFeedbackId("campaign-42:sample-news:newsletter"), false);
  assert.equal(isForwarderFeedbackId(""), false);
});
