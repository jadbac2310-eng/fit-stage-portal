import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { areasFromText, buildOrgChart, ORG_OWNER_ID, ORG_GLOBAL_LEAD_ID, ORG_JAPAN_LEAD_ID } = await createJiti(import.meta.url).import("../lib/org-chart.ts");

test("エリアの文から都道府県を拾う（東京都の「京都」は拾わない）", () => {
  assert.deepEqual(areasFromText("東京都江東区"), ["tokyo"]);
  assert.deepEqual(areasFromText("大阪市・北摂・神戸"), ["osaka", "hyogo"]);
  assert.deepEqual(areasFromText("東京都・京都市"), ["tokyo", "kyoto"]);
  assert.deepEqual(areasFromText(""), []);
});

test("チームとエリアに分かれ、リーダーと動いていない人は一覧に出ない", () => {
  const c = buildOrgChart([
    { id: ORG_OWNER_ID, name: "坂根尚樹", isOwner: true },
    { id: ORG_GLOBAL_LEAD_ID, name: "Ancora Samuel", team: "english" },
    { id: ORG_JAPAN_LEAD_ID, name: "野口愛美" },
    { id: "new-en", name: "New Person", team: "english", languages: "English・日本語（N4）", areas: "Kobe" },
    { id: "new-ja", name: "新しい人" },
    { id: "4ce08ab6-0ad2-4841-a85d-cad58d4363a4", name: "藤島 秀伍", team: "english" },
    { id: "1766f0e9-3486-4904-a5bd-af19708b52f4", name: "中村　優太" },
    { id: "late", name: "山根 詩乃", areas: "京都" },
  ]);
  assert.equal(c.global.lead.ja, "サム");
  assert.equal(c.japan.lead.ja, "野口 愛美");
  assert.deepEqual(c.global.areas.map((a) => a.key), ["tokyo", "hyogo"]);
  assert.equal(c.global.areas[1].people[0].note, "英語・日本語");
  assert.deepEqual(c.japan.noArea.map((p) => p.ja), ["新しい人"]);
  // 藤島さんは両方に出る
  assert.equal(c.japan.areas.find((a) => a.key === "tokyo").people[0].extra, true);
  const all = JSON.stringify(c);
  assert.ok(!all.includes("中村"));
  // 担当者マスタに登録されたら二重に出ない。写真は引き継ぎ、エリアは入れたほうが先
  const yamane = c.japan.areas.flatMap((a) => a.people.filter((p) => p.ja === "山根 詩乃").map((p) => [a.key, p.id, p.photo]));
  assert.deepEqual(yamane, [["kyoto", "late", "/org/yamane.webp"]]);
});
