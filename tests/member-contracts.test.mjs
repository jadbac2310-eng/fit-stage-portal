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

test("サム・野口に渡す一覧に、報酬・口座・在留資格の種類・メモが入らない", async () => {
  const { createJiti } = await import("jiti");
  const j = createJiti(import.meta.url);
  const { contractListRows } = await j.import("../lib/member-contracts-types.ts");
  const { canSeeContractList, PIPELINE_EDITOR_IDS } = await j.import("../lib/pipeline-access.ts");
  const rows = contractListRows(
    [{ id: "a", name: "A", bankAccountNumber: "SECRET0" }, { id: "b", name: "B" }],
    { a: { memberId: "a", status: "signed", signedOn: "2027-01-01", specialTerms: "SECRET1", memo: "SECRET2", residenceStatus: "SECRET3", nationality: "foreign", residenceExpiry: "2027-01-20", missingInfo: "口座" } },
    "2027-01-02",
  );
  assert.ok(!/SECRET|nationality|foreign/.test(JSON.stringify(rows)));
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.alerts.length]), [["a", "signed", 1], ["b", "preparing", 0]]);
  assert.match(rows[0].alerts[0].en, /18 day/);
  assert.equal(canSeeContractList({ id: "x", isOwner: true }), true);
  assert.equal(canSeeContractList({ id: PIPELINE_EDITOR_IDS[0] }), true);
  assert.equal(canSeeContractList({ id: "x", isAdmin: true }), false);
  assert.equal(canSeeContractList(null), false);
});
