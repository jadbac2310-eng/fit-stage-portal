// 前日18時の「明日の予定」の並べ方と日付のテスト（2026-12-22）。ネットにはつながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { formatGroups, tomorrowRange, digestRef, trialsWithoutConsent, placeRank } = await jiti.import("../lib/tomorrow-digest.ts");

test("日本時間の夕方に呼ぶと、翌日の0時〜翌々日0時を読む", () => {
  const r = tomorrowRange(new Date("2026-12-22T09:00:00Z")); // 日本時間 12/22 18:00
  assert.equal(r.date, "2026-12-23");
  assert.equal(r.fromIso, "2026-12-22T15:00:00.000Z");
  assert.equal(r.toIso, "2026-12-23T15:00:00.000Z");
  assert.equal(digestRef(r.date), "tomorrow-digest:2026-12-23");
});

test("グループごとに、終日を先に・あとは時刻順。空のグループは出さない", () => {
  const text = formatGroups("📅 明日 12/23(水) の予定", [
    { title: "曽根城山店", lines: [
      { startAt: "2026-12-23T05:00:00Z", text: "A様／坂根" },
      { startAt: "2026-12-23T00:30:00Z", text: "B様（体験）／サム" },
    ] },
    { title: "オンライン", lines: [] },
    { title: "自分の予定", lines: [{ startAt: "2026-12-22T15:00:00Z", allDay: true, text: "研修" }] },
  ]);
  assert.equal(text, [
    "📅 明日 12/23(水) の予定",
    "", "■ 曽根城山店（2件）", "09:30 B様（体験）／サム", "14:00 A様／坂根",
    "", "■ 自分の予定（1件）", "終日 研修",
  ].join("\n"));
  assert.equal(formatGroups("見出し", [{ title: "空", lines: [] }]), "");
});

test("庄内・曽根 → レンタルジム → ほかの店舗 → 出張 → オンライン", () => {
  assert.ok(placeRank("priority-store") < placeRank("rental"));
  assert.ok(placeRank("rental") < placeRank("store"));
  assert.ok(placeRank("store") < placeRank("onsite"));
  assert.ok(placeRank("onsite") < placeRank("online"));
});

test("同意の記録が無い体験だけを出す（お客さまの id か、id の無い記録は名前で照らす）", () => {
  const trials = [
    { customerId: "c1", customerName: "山田 花子" },
    { customerId: "c2", customerName: "佐藤 一郎" },
    { customerId: "c3", customerName: "鈴木 次郎" },
  ];
  const out = trialsWithoutConsent(trials, [
    { customerId: "c1", fullName: "山田花子" },
    { fullName: "佐藤　一郎" },
  ]);
  assert.deepEqual(out.map((t) => t.customerId), ["c3"]);
});

test("確認・同意の行は、あいみさんには日本語・サムには英語のお客さまの分だけ", async () => {
  const { forLangs } = await jiti.import("../lib/tomorrow-digest.ts");
  const rows = [{ c: "ja1" }, { c: "en1" }];
  const eng = new Set(["en1"]);
  assert.deepEqual(forLangs(rows, (r) => r.c, eng, { ja: true, en: false }).map((r) => r.c), ["ja1"]);
  assert.deepEqual(forLangs(rows, (r) => r.c, eng, { ja: false, en: true }).map((r) => r.c), ["en1"]);
  assert.deepEqual(forLangs(rows, (r) => r.c, eng, { ja: true, en: true }).map((r) => r.c), ["ja1", "en1"]);
});
