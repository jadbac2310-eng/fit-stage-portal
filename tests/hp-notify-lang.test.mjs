// HP から届くお客さまの知らせを、言語で分けるテスト（2026-12-19 尚樹「外人の通知はサムに、日本人の通知はあゆみに」）。ネット・DB につながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { hpNotifyTargets, withNominatedTrainer } = await jiti.import("../lib/line-notify.ts");

const base = { lineUserId: "U", lineNotify: true };
const members = [
  { ...base, id: "owner", isAdmin: true },
  { ...base, id: "noguchi", isAdmin: false, notifyCustomer: true },
  { ...base, id: "sam", isAdmin: false, notifyRecruit: true, notifyCustomerEn: true },
  { ...base, id: "other", isAdmin: false },
];
const ids = (arr) => arr.map((m) => m.id).sort();

test("日本語のお客さまの知らせは、管理者と野口へ", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV")), ["noguchi", "owner"]);
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "ja")), ["noguchi", "owner"]);
});

test("英語のお客さまの知らせは、管理者とサムへ（野口には行かない）", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "en")), ["owner", "sam"]);
});

test("トレーナー応募は、言語に関係なく管理者とサムへ", () => {
  assert.deepEqual(ids(hpNotifyTargets(members, "recruit", "X_UNUSED_ENV")), ["owner", "sam"]);
});

// 日本語のフォームなのに日本語の字が無い送信は、両方へ（同日 尚樹「ややこしいやつは2人ともに送って」）
const { japaneseFormLang } = await jiti.import("../lib/line-notify.ts");

test("日本語の字があれば日本語の担当だけ", () => {
  assert.equal(japaneseFormLang("山田 太郎", "肩こりが気になります"), "ja");
  assert.equal(japaneseFormLang("Taro Yamada", "江坂で受けたい"), "ja");
  assert.equal(japaneseFormLang("ﾔﾏﾀﾞ"), "ja");
});

test("日本語の字が1つも無ければ両方の担当へ", () => {
  assert.equal(japaneseFormLang("John Smith", "I want to lose weight", undefined, ""), "both");
  assert.deepEqual(ids(hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "both")), ["noguchi", "owner", "sam"]);
});

// 2026-12-29 尚樹「サム指名で庄内の体験が来たのに、俺にしか届かへん。あいみとサムにも」
test("指名されたトレーナーにも送る（日本語のフォームでサムが指名されたとき）", () => {
  const t = hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "ja");
  assert.deepEqual(ids(withNominatedTrainer(t, members, "sam")), ["noguchi", "owner", "sam"]);
});

test("指名が無い・もう宛先にいる・LINE を連携していない人は足さない", () => {
  const t = hpNotifyTargets(members, "customer", "X_UNUSED_ENV", "ja");
  assert.deepEqual(ids(withNominatedTrainer(t, members, null)), ["noguchi", "owner"]);
  assert.deepEqual(ids(withNominatedTrainer(t, members, "noguchi")), ["noguchi", "owner"]);
  const noLine = [...members, { id: "karl", isAdmin: false, lineUserId: null, lineNotify: true }];
  assert.deepEqual(ids(withNominatedTrainer(t, noLine, "karl")), ["noguchi", "owner"]);
  assert.deepEqual(ids(withNominatedTrainer(t, members, "nobody")), ["noguchi", "owner"]);
});
