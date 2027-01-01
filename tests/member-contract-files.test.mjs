// 契約書の PDF（2026-12-26）のファイル名から人を探すテスト。走らせ方： npm test（ネット・DB につながない）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const T = await jiti.import("../lib/member-contract-files-types.ts");
const M = [
  { id: "sam", name: "Ancora Samuel" }, { id: "karam", name: "Karam Alomari" }, { id: "luke", name: "クーパー　流久" },
  { id: "taka", name: "高橋 奈七永" }, { id: "iga", name: "井学　直美" }, { id: "noguchi", name: "野口愛美" },
];

test("日本語の名前（様つき・空白なし）で当たる", () => {
  assert.equal(T.matchContractFile("業務委託契約書_高橋奈七永様.pdf", M)?.id, "taka");
  assert.equal(T.matchContractFile("業務委託契約書_井学直美様.pdf", M)?.id, "iga");
  assert.equal(T.matchContractFile("業務委託契約書_野口愛美様.pdf", M)?.id, "noguchi");
});

test("英語の名前は姓と名の順が逆でも当たる", () => {
  assert.equal(T.matchContractFile("業務委託契約書_Samuel_Ancora.pdf", M)?.id, "sam");
  assert.equal(T.matchContractFile("業務委託契約書_Karam_Alomari.pdf", M)?.id, "karam");
});

test("名前が違う書き方の人は当てない（画面で選んでもらう）", () => {
  assert.equal(T.matchContractFile("業務委託契約書_Luke_Cooper.pdf", M), undefined);
  assert.equal(T.matchContractFile("契約書.pdf", M), undefined);
});

test("大きさの表示", () => {
  assert.equal(T.formatSize(591641), "578KB");
  assert.equal(T.formatSize(1220756), "1.2MB");
});

test("本人が契約書を開けるのは、契約が「締結済み」のときだけ（2027-01-01）", async () => {
  const { memberCanSeeContractFiles } = await createJiti(import.meta.url).import("../lib/member-contract-files-types.ts");
  assert.equal(memberCanSeeContractFiles("signed"), true);
  for (const s of ["sent", "preparing", "waiting_info", undefined, null]) assert.equal(memberCanSeeContractFiles(s), false);
});
