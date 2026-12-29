// 応募者・新規のお客さまの「担当」の見抜き方（2026-12-29）。ネット・DB につながない。名前は作り物。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const O = await jiti.import("../lib/pipeline-owner.ts");
const L = await jiti.import("../lib/pipeline-logic.ts");

const staff = [
  { id: "own", name: "代表 太郎", email: "owner@example.com", isOwner: true },
  { id: "desk", name: "受付 花子", email: "hanako@example.com" },
  { id: "sam", name: "Sample Samuel", email: "sam@example.com" },
];

test("メールの文の名乗り・署名から書いた人を見抜く", () => {
  assert.equal(O.detectOwnerFromMail("山田様\n\nFIT STAGE の受付です。\nご希望の日時を教えてください。\n\n受付 花子", staff), "desk");
  assert.equal(O.detectOwnerFromMail("Hi John,\nThanks for your message.\n\nBest,\nSam", staff), "sam");
  assert.equal(O.detectOwnerFromMail("Hello,\nIt is the same price.\nBest regards", staff), undefined); // same は Sam ではない
});

test("代表の決まった署名があっても、ほかの人の名前があればその人。代表だけなら代表", () => {
  assert.equal(O.detectOwnerFromMail("受付の花子です。ご案内します。\n\n――\nFIT STAGE\n代表：代表 太郎", staff), "desk");
  assert.equal(O.detectOwnerFromMail("ご案内します。\n\nFIT STAGE\n代表：代表 太郎", staff), "own");
});

test("「花子様」「花子さん」は相手を呼んでいるので数えない。引用の中の名前も数えない", () => {
  assert.equal(O.detectOwnerFromMail("花子様\nお世話になります。", staff), undefined);
  assert.equal(O.detectOwnerFromMail("承知しました。\n\n> 受付 花子です。よろしくお願いします。", staff), undefined);
  assert.equal(O.detectOwnerFromMail("Thanks.\n\nOn Mon, Dec 28, 2026 Sam <sam@example.com> wrote:\nSam here", staff), undefined);
});

test("見込み：応募者は応募の担当、英語の人は英語の担当、ほかは日本語の担当", () => {
  const desk = [{ id: "sam", notifyRecruit: true, notifyCustomerEn: true }, { id: "desk", notifyCustomer: true }];
  assert.equal(O.guessOwner({ kind: "applicant", source: "recruit_form" }, desk), "sam");
  assert.equal(O.guessOwner({ kind: "lead", source: "whatsapp", name: "田中" }, desk), "sam");
  assert.equal(O.guessOwner({ kind: "lead", source: "email", name: "John Smith", detail: "Hello, I'd like a trial" }, desk), "sam");
  assert.equal(O.guessOwner({ kind: "lead", source: "line_store", name: "たなか", detail: "体験したいです" }, desk), "desk");
  assert.equal(O.guessOwner({ kind: "lead", source: "line_store", name: "naru" }, [{ id: "desk", notifyCustomer: true }]), "desk");
});

test("取り込み：メールで見抜いた担当は、空のときだけ入れる。手で決めた担当・もう入っている担当は変えない", () => {
  const now = Date.parse("2026-12-29T09:00:00Z");
  const row = {
    id: "r1", kind: "lead", source: "email", dedupe_key: "email:a@example.com", name: "x", email: "a@example.com", phone: null, area: null, detail: null,
    first_at: "2026-12-20T00:00:00.000Z", last_in_at: "2026-12-20T00:00:00.000Z", last_out_at: null,
    contacted: false, contacted_manual: null, interview_at: null, interview_manual: false,
    status: "new", status_manual: false, gmail_thread_ids: [], owner_member_id: null, owner_manual: false,
  };
  const f = { kind: "lead", source: "email", key: row.dedupe_key, ownerSeen: "desk" };
  assert.equal(L.patchRow(row, f, now).owner_member_id, "desk");
  assert.equal(L.patchRow({ ...row, owner_member_id: "sam" }, f, now), null);
  assert.equal(L.patchRow({ ...row, owner_manual: true }, f, now), null);
  assert.equal(L.newRow({ ...f, firstAtMs: now }, now).owner_member_id, "desk");
});

test("空白の無い日本語の名前は、姓（先頭2字）・名でも当たる。「姓 名」と書いた署名も同じ人。呼び名も当たる", () => {
  const st = [
    { id: "own", name: "代表太郎", isOwner: true },
    { id: "desk", name: "受付花子", aliases: ["Hana", "はなこ"] },
  ];
  assert.deepEqual(O.staffTokens(st[1]).sort(), ["Hana", "はなこ", "受付", "受付花子", "花子"].sort());
  assert.equal(O.detectOwnerFromMail("FIT STAGE の受付です。ご連絡ありがとうございます。", st), "desk");
  assert.equal(O.detectOwnerFromMail("ご案内します。\n\n代表：代表 太郎", st), "own");
  assert.equal(O.detectOwnerFromMail("Thanks for reaching out!\nHana", st), "desk");
  assert.equal(O.detectOwnerFromMail("はなこです。日程をお送りします。\n\n代表：代表 太郎", st), "desk");
});

test("WhatsApp：こちらの返信の語尾の名前から見抜く（新しい返信が先）。自動の返事は数えない", async () => {
  assert.equal(O.detectOwnerFromChat(["Thanks! We have a slot on Friday.\nSam", "See you then."], staff), "sam");
  assert.equal(O.detectOwnerFromChat(["ご連絡ありがとうございます。受付 花子", "Great, see you! - Sam"], staff), "sam");
  assert.equal(O.detectOwnerFromChat(["OK", "See you"], staff), undefined);
  const W = await jiti.import("../lib/whatsapp-logic.ts");
  const g = W.groupWaLeads([
    { wa_id: "8190", direction: "in", profile_name: "J", text: "Hi", sent_at: "2026-12-28T00:00:00Z" },
    { wa_id: "8190", direction: "out", profile_name: null, text: "Thank you for contacting FIT STAGE (auto)", sent_at: "2026-12-28T00:00:02Z" },
    { wa_id: "8190", direction: "out", profile_name: null, text: "Hello! Friday works. Sam", sent_at: "2026-12-28T01:00:00Z" },
  ])[0];
  assert.deepEqual(g.outTexts, ["Hello! Friday works. Sam"]);
});

test("公式LINE：お客さまがこちらを名前で呼んでいれば、その人。呼んでいなければ決めない", () => {
  assert.equal(O.detectOwnerFromInbound(["花子さん、ありがとうございます。", "金曜でお願いします"], staff), "desk");
  assert.equal(O.detectOwnerFromInbound(["Thanks Sam!"], staff), "sam");
  assert.equal(O.detectOwnerFromInbound(["花子です。体験したいです"], staff), undefined); // お客さま自身の名前
  assert.equal(O.detectOwnerFromInbound(["花子さん", "Hi Sam"], staff), undefined); // 2人が同じ数
});
