// トレーナーの振込先の口座（2026-12-20 尚樹「口座も入れられるようにして」）の読み取りのテスト。DB にはつながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { readMemberPrivate, normalizeAccountNumber, hasMemberPrivate } = await jiti.import("../lib/member-private.ts");

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test("口座の欄を読む：全角の番号は半角の数字だけに、種類は決まった選択肢だけ", () => {
  const p = readMemberPrivate(form({ privateField: "1", bankName: " 〇〇銀行 ", bankBranch: "江坂支店", bankAccountType: "普通", bankAccountNumber: "１２３-４５６７", bankAccountHolder: "ヤマダ タロウ" }));
  assert.equal(p.bankName, "〇〇銀行");
  assert.equal(p.bankBranch, "江坂支店");
  assert.equal(p.bankAccountType, "普通");
  assert.equal(p.bankAccountNumber, "1234567");
  assert.equal(p.bankAccountHolder, "ヤマダ タロウ");
  assert.equal(readMemberPrivate(form({ privateField: "1", bankAccountType: "なにか" })).bankAccountType, undefined);
});

test("欄の無いフォームからは読まない・空かどうかの判定", () => {
  assert.equal(readMemberPrivate(form({ bankName: "〇〇銀行" })), undefined);
  assert.equal(hasMemberPrivate(readMemberPrivate(form({ privateField: "1" }))), false);
  assert.equal(hasMemberPrivate(readMemberPrivate(form({ privateField: "1", bankBranch: "本店" }))), true);
  assert.equal(normalizeAccountNumber("ab 12"), "12");
});
