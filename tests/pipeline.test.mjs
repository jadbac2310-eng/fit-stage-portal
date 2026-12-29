// 応募者・新規のお客さま（/pipeline）の「計算だけ」の部分のテスト（ネット・DB につながない。名前・アドレスは作り物）。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const L = await jiti.import("../lib/pipeline-logic.ts");

const H = 3600_000;
const NOW = Date.UTC(2026, 11, 17, 3, 0); // 2026-12-17 12:00 JST

// ─── Formspree の本文 ─────────────────────────────────

test("Formspree の本文（項目名の次の行に値がある形）を読む", () => {
  const body = [
    "Hey there,", "", "Someone just submitted your form.", "",
    "お名前:", "Jordan Sample", "",
    "メールアドレス:", "Jordan.Sample@Example.com", "",
    "電話番号:", "000-0000-0000", "",
    "お住まいの地域:", "東京都中野区", "",
    "在留資格:", "留学", "",
    "経歴_自己PR:", "Applying for: Tokyo", "", "Five years of coaching.", "Second line.", "",
    "フォーム言語:", "en",
  ].join("\n");
  const f = L.parseFormFields(body);
  assert.equal(f["お名前"], "Jordan Sample");
  assert.equal(f["メールアドレス"], "Jordan.Sample@Example.com");
  assert.equal(f["フォーム言語"], "en");
  const a = L.applicantFromFormMail(body);
  assert.equal(a.name, "Jordan Sample");
  assert.equal(a.email, "jordan.sample@example.com");
  assert.equal(a.phone, "000-0000-0000");
  assert.equal(a.area, "東京都中野区・Tokyo・留学");
  assert.equal(a.detail, "Five years of coaching.");
});

test("Formspree の本文（同じ行に値がある形）と、日本語の希望エリア", () => {
  const body = "お名前: 見本 太郎\nメールアドレス: taro.sample@example.jp\nお住まいの地域: 名古屋市\n経歴_自己PR: 希望エリア：名古屋・愛知\n指導歴5年です。\n種別: 業務委託トレーナーへの応募";
  const a = L.applicantFromFormMail(body);
  assert.equal(a.name, "見本 太郎");
  assert.equal(a.email, "taro.sample@example.jp");
  assert.equal(a.area, "名古屋市・名古屋・愛知");
  assert.equal(a.detail, "指導歴5年です。");
});

test("本文の途中の「：」入りの文は、知らない項目名なので値の続きになる", () => {
  const f = L.parseFormFields("経歴_自己PR:\n目標：お客様の笑顔\nメモ: そのまま\nお名前: A");
  assert.equal(f["経歴_自己PR"], "目標：お客様の笑顔\nメモ: そのまま");
  assert.equal(f["お名前"], "A");
});

test("メールが読めない通知は、メールを空にする", () => {
  assert.equal(L.applicantFromFormMail("お名前: X\nメールアドレス: not-an-email").email, "");
});

test("受け口の中身（自己PR の先頭の在留資格・希望エリア）を読む", () => {
  const a = L.applicantFromWebhook({
    full_name: " Alex Sample ", email: "ALEX@example.com", area: "京都市左京区",
    message: "【業務委託トレーナー（日本語ページ）からの応募】\n在留資格: ワーキングホリデー（目安: 制限あり）\n\n希望エリア：京都\nI coached boxing for 4 years.",
  });
  assert.equal(a.name, "Alex Sample");
  assert.equal(a.email, "alex@example.com");
  assert.equal(a.area, "京都市左京区・京都・ワーキングホリデー");
  assert.equal(a.detail, "I coached boxing for 4 years.");
});

test("HP のお問い合わせの控えから、電話と1行", () => {
  const r = L.contactFormInfo("種別: 出張パーソナル（お住まいの地域のご相談）\nお名前: 見本 花子\n電話: 000-1111-2222\n\n父のために相談したいです。\n二行目", "HPのお問い合わせ");
  assert.equal(r.phone, "000-1111-2222");
  assert.equal(r.detail, "出張パーソナル（お住まいの地域のご相談）／父のために相談したいです。");
});

// ─── 鍵 ───────────────────────────────────────────────

test("鍵：メールは小文字・空白なし、LINE はアカウントと userId", () => {
  assert.equal(L.emailKey("  Sam.Sample@Example.COM "), "email:sam.sample@example.com");
  assert.equal(L.lineKey("store", "U123"), "line:store:U123");
  assert.equal(L.manualKey("instagram-x"), "manual:instagram-x");
  assert.equal(L.normEmail("mailto:A@B.co"), "a@b.co");
  assert.equal(L.normEmail("nope"), "");
});

test("お客さまに入れない会社のドメイン", () => {
  assert.equal(L.isBlockedLeadAddress("someone@grantia.co.jp"), true);
  assert.equal(L.isBlockedLeadAddress("x@mail.freeside.co.jp"), true);
  assert.equal(L.isBlockedLeadAddress("info@fitstage.jp"), true);
  assert.equal(L.isBlockedLeadAddress("hanako@example.jp"), false);
});

// ─── 名前と面談 ───────────────────────────────────────

test("名前の言葉：かっこ書きを落とし、漢字だけの名前は名字の2字も", () => {
  assert.deepEqual(L.nameTokens("あやぽよ（Instagram）").sort(), ["あやぽよ"]);
  assert.ok(L.nameTokens("藤島秀伍").includes("藤島"));
  assert.ok(L.nameTokens("Daniel Frith").includes("daniel"));
  assert.ok(L.nameTokens("Daniel Frith").includes("frith"));
  assert.deepEqual(L.nameTokens("A"), []);
});

test("面談の予定：題に「面談」と名前があれば、これからの一番近いもの", () => {
  const events = [
    { title: "Daniel 面談（オンライン）", startMs: NOW + 4 * 24 * H },
    { title: "Daniel 面談 予備", startMs: NOW + 9 * 24 * H },
    { title: "Daniel とランチ", startMs: NOW + 1 * H },          // 面談ではない
    { title: "藤島さん 面談", startMs: NOW - 24 * H },
    { title: "応募者 あやぽよ さん", startMs: NOW + 22 * H },
  ];
  assert.equal(L.findInterview("Daniel Frith", events, NOW), NOW + 4 * 24 * H);
  assert.equal(L.findInterview("藤島秀伍", events, NOW, NOW - 4 * 24 * H), NOW - 24 * H);
  assert.equal(L.findInterview("あやぽよ（Instagram）", events, NOW), NOW + 22 * H);
  assert.equal(L.findInterview("Nobody Here", events, NOW), undefined);
});

test("面談の予定：応募より前に過ぎた予定は使わない", () => {
  const events = [{ title: "Sam 面談", startMs: NOW - 30 * 24 * H }];
  assert.equal(L.findInterview("Sam Sample", events, NOW, NOW - 2 * 24 * H), undefined);
});

// ─── 連絡したか ───────────────────────────────────────

test("連絡済み：応募のあとにこちらから送ったメールがある", () => {
  assert.equal(L.contactedAfter([], NOW), false);
  assert.equal(L.contactedAfter([NOW - H], NOW), false);   // 応募より前の送信は数えない
  assert.equal(L.contactedAfter([NOW - H, NOW + H], NOW), true);
  assert.equal(L.contactedAfter([NOW], undefined), true);
});

// ─── 状況 ─────────────────────────────────────────────

test("応募者の自動の状況", () => {
  assert.equal(L.autoApplicantStatus({ contacted: false, now: NOW }), "new");
  assert.equal(L.autoApplicantStatus({ contacted: true, now: NOW }), "contacted");
  assert.equal(L.autoApplicantStatus({ contacted: true, interviewAtMs: NOW + H, now: NOW }), "scheduled");
  assert.equal(L.autoApplicantStatus({ contacted: true, interviewAtMs: NOW - H, now: NOW }), "interviewed");
});

test("状況は前にだけ進む。手で決めた状況・採用・見送りは動かさない", () => {
  assert.equal(L.advanceStatus("applicant", "new", "contacted", false), "contacted");
  assert.equal(L.advanceStatus("applicant", "scheduled", "contacted", false), "scheduled"); // 戻さない
  assert.equal(L.advanceStatus("applicant", "scheduled", "interviewed", true), "interviewed"); // 手で選んでも前へ進む
  assert.equal(L.advanceStatus("applicant", "interviewed", "scheduled", true), "scheduled"); // 面談の延期は「面談予定」に戻す
  assert.equal(L.advanceStatus("applicant", "interviewed", "contacted", false), "interviewed"); // それ以外は戻さない
  assert.equal(L.advanceStatus("applicant", "hired", "scheduled", true), "hired");
  assert.equal(L.advanceStatus("applicant", "declined", "interviewed", true), "declined"); // 見送りは止まる
  assert.equal(L.advanceStatus("applicant", "declined", "interviewed", false), "declined");
  assert.equal(L.advanceStatus("applicant", "hired", "scheduled", false), "hired");
  assert.equal(L.advanceStatus("lead", "talking", "trial", false), "trial");
  assert.equal(L.advanceStatus("lead", "declined", "joined", false), "declined");
});

test("お客さまの自動の状況", () => {
  assert.equal(L.autoLeadStatus({ replied: false }), "new");
  assert.equal(L.autoLeadStatus({ replied: true }), "talking");
  assert.equal(L.autoLeadStatus({ replied: false, trial: true }), "trial");
  assert.equal(L.autoLeadStatus({ replied: true, trial: true, joined: true }), "joined");
});

// ─── 1行の取り込み ───────────────────────────────────

const stored = (over = {}) => ({
  id: "r1", kind: "applicant", source: "hp_form", dedupe_key: "email:a@example.com", name: "A Sample", email: "a@example.com",
  phone: null, area: null, detail: null, first_at: new Date(NOW - 48 * H).toISOString(), last_in_at: null, last_out_at: null,
  contacted: false, contacted_manual: null, interview_at: null, interview_manual: false, status: "new", status_manual: false,
  hidden: false, gmail_thread_ids: [], ...over,
});

test("新しい行：連絡の証拠と未来の面談があれば「日程決定」", () => {
  const r = L.newRow({ kind: "applicant", source: "email", key: "email:b@example.com", name: "B", email: "b@example.com",
    firstAtMs: NOW - H, contactedSeen: true, interviewAtMs: NOW + 24 * H, threadIds: ["t:1", "t:1"] }, NOW);
  assert.equal(r.status, "scheduled");
  assert.equal(r.contacted, true);
  assert.deepEqual(r.gmail_thread_ids, ["t:1"]);
  assert.equal(r.first_at, new Date(NOW - H).toISOString());
});

test("事実だけ足す：空の欄を埋め、連絡済みにし、状況を進める", () => {
  const p = L.patchRow(stored(), { kind: "applicant", source: "email", key: "email:a@example.com", name: "Other", area: "Tokyo",
    contactedSeen: true, lastOutMs: NOW - H, threadIds: ["t:9"] }, NOW);
  assert.equal(p.name, undefined); // 名前はもう入っているので変えない
  assert.equal(p.area, "Tokyo");
  assert.equal(p.contacted, true);
  assert.equal(p.status, "contacted");
  assert.deepEqual(p.gmail_thread_ids, ["t:9"]);
});

test("手で決めた連絡・面談は上書きしない。状況は手で選んでいても前へ進む（2026-12-23〜）", () => {
  const row = stored({ contacted: false, contacted_manual: false, interview_at: new Date(NOW + 5 * 24 * H).toISOString(), interview_manual: true,
    status: "contacted", status_manual: true });
  const p = L.patchRow(row, { kind: "applicant", source: "hp_form", key: row.dedupe_key, contactedSeen: true, interviewAtMs: NOW + 24 * H }, NOW);
  assert.deepEqual(p, { status: "scheduled" });
});

test("自動の連絡済みは、証拠が見えなくなっても未連絡に戻さない", () => {
  const p = L.patchRow(stored({ contacted: true, status: "contacted" }), { kind: "applicant", source: "hp_form", key: "email:a@example.com" }, NOW);
  assert.equal(p, null);
});

test("面談の時刻が過ぎたら「面談済み」へ（スケジュールから）", () => {
  const row = stored({ contacted: true, status: "scheduled", interview_at: new Date(NOW - H).toISOString() });
  const p = L.patchRow(row, { kind: "applicant", source: "hp_form", key: row.dedupe_key, interviewAtMs: NOW - H }, NOW);
  assert.equal(p.status, "interviewed");
  assert.equal(p.interview_at, undefined); // 同じ時刻なので書きかえない
});

test("お客さま：顧客とつながったら体験予約済み → 入会", () => {
  const row = stored({ kind: "lead", source: "email", status: "talking", contacted: true });
  assert.equal(L.patchRow(row, { kind: "lead", source: "email", key: row.dedupe_key, trial: true }, NOW).status, "trial");
  assert.equal(L.patchRow(row, { kind: "lead", source: "email", key: row.dedupe_key, trial: true, joined: true }, NOW).status, "joined");
});

test("最初の連絡の日は早いほう、最後のやりとりは遅いほう", () => {
  const row = stored({ last_in_at: new Date(NOW - 10 * H).toISOString() });
  const p = L.patchRow(row, { kind: "applicant", source: "email", key: row.dedupe_key, firstAtMs: NOW - 72 * H, lastInMs: NOW - 2 * H }, NOW);
  assert.equal(p.first_at, new Date(NOW - 72 * H).toISOString());
  assert.equal(p.last_in_at, new Date(NOW - 2 * H).toISOString());
});

// ─── 次にやること・進み具合 ─────────────────────────────

const iso = (ms) => new Date(ms).toISOString();

test("次にやること：応募者", () => {
  const base = { kind: "applicant", status: "new", contacted: false };
  assert.equal(L.nextStep(base, NOW).code, "contact");
  assert.equal(L.nextStep(base, NOW).ours, true);
  // こちらから送って相手の返事待ち（送って2日）
  const waiting = L.nextStep({ ...base, status: "contacted", contacted: true, lastInAt: iso(NOW - 72 * H), lastOutAt: iso(NOW - 48 * H) }, NOW);
  assert.equal(waiting.code, "wait");
  assert.equal(waiting.days, 2);
  assert.equal(waiting.ours, false);
  // 相手から返事が来ている
  assert.equal(L.nextStep({ ...base, status: "contacted", contacted: true, lastInAt: iso(NOW - 1 * H), lastOutAt: iso(NOW - 5 * H) }, NOW).code, "reply");
  // 連絡済み（手で）だが Gmail の記録が無い → 日程を出す
  assert.equal(L.nextStep({ ...base, status: "contacted", contacted: true }, NOW).code, "set_date");
  // 面談が先にある
  const iv = L.nextStep({ ...base, status: "scheduled", contacted: true, interviewAt: iso(NOW + 24 * H) }, NOW);
  assert.equal(iv.code, "interview");
  // 面談が過ぎた
  assert.equal(L.nextStep({ ...base, status: "scheduled", contacted: true, interviewAt: iso(NOW - 24 * H) }, NOW).code, "decide");
  assert.equal(L.nextStep({ ...base, status: "interviewed", contacted: true }, NOW).code, "decide");
  // 採用・見送りは終わり
  assert.equal(L.nextStep({ ...base, status: "hired", contacted: true }, NOW).code, "done");
  assert.equal(L.nextStep({ ...base, status: "declined", contacted: true }, NOW).code, "done");
});

test("次にやること：お客さま", () => {
  const base = { kind: "lead", status: "new", contacted: false };
  assert.equal(L.nextStep(base, NOW).code, "contact");
  // LINE は返信の記録が無い：手で返信済み → 返事待ち（日数なし）
  const line = L.nextStep({ ...base, status: "talking", contacted: true, lastInAt: iso(NOW - H) }, NOW);
  assert.equal(line.code, "wait");
  assert.equal(line.days, undefined);
  assert.equal(L.nextStep({ ...base, status: "trial", contacted: true }, NOW).code, "trial");
  assert.equal(L.nextStep({ ...base, status: "joined", contacted: true }, NOW).code, "done");
});

test("並び：こちらの番が先、終わった人が最後", () => {
  const ranks = ["contact", "interview", "wait", "done"].map((code) => L.nextStepRank({ code, ours: code === "contact" }));
  assert.deepEqual(ranks, [0, 1, 2, 3]);
});

test("進み具合の目盛り", () => {
  assert.deepEqual(L.stageIndex("applicant", "scheduled"), { index: 2, total: 5 });
  assert.deepEqual(L.stageIndex("applicant", "declined"), { index: -1, total: 5 });
  assert.deepEqual(L.stageIndex("lead", "trial"), { index: 2, total: 4 });
});

// 2026-12-18：会社からの売り込みは、新規のお客さまに入れても「外した行」にする
test("売り込み（営業）の見分け", async () => {
  const { isSalesPitch, newRow } = await jiti.import("../lib/pipeline-logic.ts");
  // 集客代行の営業（HP のお問い合わせから届いた形）
  assert.equal(isSalesPitch("株式会社◯◯の渡部です。貴社のサービスに興味のある見込み顧客を、1件3,000円からの完全成果報酬でご紹介させていただけないでしょうか？初期費用や月額固定費は一切かかりません。"), true);
  assert.equal(isSalesPitch("貴ジムのホームページについても、AI検索対策が不足している項目をまとめてご提示できます。導入事例をご覧ください。"), true);
  assert.equal(isSalesPitch("突然のご連絡失礼いたします。ホームページ制作を行っている◯◯と申します。御社のホームページを拝見しました。"), true);
  assert.equal(isSalesPitch("貴店のお客様の栄養補給に、プロテインバーの卸売のご提案でご連絡いたしました。卸価格：1本351円"), true);
  assert.equal(isSalesPitch("御社の業務に合わせた動く試作を1つ、無料でお作りします。"), true);
  // 「貴社」と書かない営業（決まり文句で見分ける。2026-12-18）
  assert.equal(isSalesPitch("突然のご連絡失礼いたします。チラシのデザイン制作をしている◯◯と申します。写真を送っていただくだけで無料でお見積りします。※今後のご案内が不要な場合は「不要」とだけご返信ください。"), true);
  assert.equal(isSalesPitch("ジム・フィットネス事業者様の集客をお手伝いしている◯◯と申します。体験予約が21件から55件に増えた支援先もあり、15分ほどお話しできませんか？"), true);
  // お客さまの相談は営業にしない
  assert.equal(isSalesPitch("弊社の社員向けに、出張パーソナルトレーニングをお願いできますか。人数は5名ほどです。"), false);
  assert.equal(isSalesPitch("父親（70代）の体力が落ちていて、出張パーソナルをお願いしたいです。"), false);
  assert.equal(isSalesPitch("貴社のトレーナーさんに来ていただけますか。ご提案いただけると助かります。"), false);
  assert.equal(isSalesPitch("はじめまして。長期のパーソナルトレーニングを受けたいです。条件に応じた契約内容と費用のお見積もりをご提示いただけますと幸いです。正式契約前の面談・体験の可否も教えてください。"), false);
  assert.equal(isSalesPitch("母の家事のお手伝いをしている時間が長く、運動の時間が取れません。週1回だけでも来ていただけますか。"), false);
  // 営業は外した行として入る。ふつうの人は hidden を付けない
  const base = { kind: "lead", source: "contact_form", key: "email:a@example.com", firstAtMs: 0, lastInMs: 0 };
  assert.equal(newRow({ ...base, pitch: true }, 1).hidden, true);
  assert.equal("hidden" in newRow(base, 1), false);
});

test("やりとり完了（お客さま）：体験・入会が入れば先へ進む。ほかはそのまま。次にやることは「完了」", () => {
  assert.equal(L.advanceStatus("lead", "closed", "talking", true), "closed");
  assert.equal(L.advanceStatus("lead", "closed", "new", true), "closed");
  assert.equal(L.advanceStatus("lead", "closed", "trial", true), "trial");
  assert.equal(L.advanceStatus("lead", "closed", "joined", true), "joined");
  assert.equal(L.nextStep({ kind: "lead", status: "closed", contacted: true }, Date.now()).code, "done");
  assert.deepEqual(L.stageIndex("lead", "closed"), { index: -1, total: 4 });
});

test("やりとり完了にした人から、また届いたら「やりとり中」に戻す。届いていなければ戻さない", () => {
  const now = Date.parse("2026-12-29T09:00:00Z");
  const row = {
    kind: "lead", source: "line_store", dedupe_key: "line:store:U1", name: "x", email: null, phone: null, area: null, detail: null,
    first_at: "2026-12-20T00:00:00.000Z", last_in_at: "2026-12-20T00:00:00.000Z", last_out_at: "2026-12-21T00:00:00.000Z",
    contacted: true, contacted_manual: true, interview_at: null, interview_manual: false,
    status: "closed", status_manual: true, gmail_thread_ids: [],
  };
  const f = { kind: "lead", source: "line_store", key: row.dedupe_key };
  assert.equal(L.patchRow(row, { ...f, lastInMs: Date.parse("2026-12-20T00:00:00Z") }, now), null);
  const back = L.patchRow(row, { ...f, lastInMs: Date.parse("2026-12-28T00:00:00Z") }, now);
  assert.equal(back.status, "talking");
  assert.equal(back.status_manual, false);
  // 体験の予約が入ったら、体験予約済みへ
  assert.equal(L.patchRow(row, { ...f, trial: true }, now).status, "trial");
});
