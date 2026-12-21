// 契約管理（2026-12-21）の判定のテスト。走らせ方： npm test（ネット・DB につながない）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const T = await jiti.import("../lib/member-contracts-types.ts");
const TODAY = "2026-12-21";

test("在留期間の満了日が2か月以内なら目立たせる（ちょうど2か月後も入る）", () => {
  assert.equal(T.contractAlerts({ nationality: "foreign", residenceExpiry: "2027-02-21" }, TODAY).length, 1);
  assert.equal(T.contractAlerts({ nationality: "foreign", residenceExpiry: "2027-02-22" }, TODAY).length, 0);
  const a = T.contractAlerts({ residenceExpiry: "2027-01-10" }, TODAY)[0];
  assert.match(a.text, /あと20日/);
});

test("もう過ぎていたら「過ぎています」", () => {
  const a = T.contractAlerts({ nationality: "foreign", residenceExpiry: "2026-12-01" }, TODAY)[0];
  assert.equal(a.past, true);
  assert.match(a.text, /過ぎています/);
});

test("日本国籍の人は見ない", () => {
  assert.equal(T.contractAlerts({ nationality: "japanese", residenceExpiry: "2026-12-30", workRestriction: "not_allowed" }, TODAY).length, 0);
});

test("就労不可で資格外活動許可が無い人は目立たせる。許可があれば、その期限を見る", () => {
  assert.equal(T.contractAlerts({ nationality: "foreign", workRestriction: "not_allowed" }, TODAY)[0].kind, "not_allowed");
  assert.equal(T.contractAlerts({ nationality: "foreign", workRestriction: "not_allowed", outsidePermission: true, outsidePermissionExpiry: "2027-06-01" }, TODAY).length, 0);
  assert.equal(T.contractAlerts({ nationality: "foreign", workRestriction: "not_allowed", outsidePermission: true, outsidePermissionExpiry: "2027-01-15" }, TODAY)[0].kind, "permission");
});

test("月を足すときは月末で詰める", () => {
  assert.equal(T.addMonthsYmd("2026-12-31", 2), "2027-02-28");
  assert.equal(T.addMonthsYmd("2026-12-21", 2), "2027-02-21");
});

test("送信日・締結日を新しく入れたら状態が進む。手で選んだ状態は、日付を変えなければそのまま", () => {
  assert.equal(T.nextContractStatus({}, { status: "waiting_info", gmoSentOn: "2026-12-21" }), "sent");
  assert.equal(T.nextContractStatus({ gmoSentOn: "2026-12-20" }, { status: "sent", gmoSentOn: "2026-12-20", signedOn: "2026-12-21" }), "signed");
  assert.equal(T.nextContractStatus({ gmoSentOn: "2026-12-20" }, { status: "waiting_info", gmoSentOn: "2026-12-20" }), "waiting_info");
  assert.equal(T.nextContractStatus({ signedOn: "2026-12-20" }, { status: "preparing", signedOn: "2026-12-20" }), "preparing");
});

test("並び：目立たせる人 → 情報待ち → 準備中 → 送信済み → 締結済み", () => {
  const keys = [
    { status: "signed" }, { status: "sent" }, { status: "preparing" }, { status: "waiting_info" },
    { status: "signed", nationality: "foreign", residenceExpiry: "2027-01-01" },
  ].map((c) => T.contractSortKey(c, TODAY));
  assert.deepEqual(keys, [4, 3, 2, 1, 0]);
  assert.equal(T.contractSortKey(undefined, TODAY), 2);
});
