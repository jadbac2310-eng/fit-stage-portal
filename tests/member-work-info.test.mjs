// エリア・時間帯の早見（2026-12-25）。住所から「市区町村まで」を取り出す所のテスト。
// 受付の担当には番地・建物を渡さないので、切りすぎ・切らなさすぎが無いことを確かめる。作り物の住所だけ。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { cityOf, hasWorkInfo } = await jiti.import("../lib/member-work-info-types.ts");

test("政令指定都市は区まで", () => {
  assert.equal(cityOf("兵庫県神戸市東灘区〇〇1丁目2-3-401"), "兵庫県神戸市東灘区");
  assert.equal(cityOf("大阪府大阪市城東区〇〇6丁目1-1 マンション 503号室"), "大阪府大阪市城東区");
  assert.equal(cityOf("京都府京都市北区紫野〇〇町55"), "京都府京都市北区");
  assert.equal(cityOf("大阪府堺市堺区〇〇町1-1"), "大阪府堺市堺区");
});

test("東京23区・ふつうの市・郡の町", () => {
  assert.equal(cityOf("東京都北区上〇〇2丁目4-7"), "東京都北区");
  assert.equal(cityOf("大阪府吹田市江坂町1-2-3"), "大阪府吹田市");
  assert.equal(cityOf("大阪府豊中市庄内〇〇町1-1"), "大阪府豊中市");
  assert.equal(cityOf("兵庫県川辺郡猪名川町〇〇1"), "兵庫県川辺郡猪名川町");
});

test("郵便番号・空白が付いていても同じ", () => {
  assert.equal(cityOf("〒658-0064 兵庫県神戸市東灘区〇〇1丁目"), "兵庫県神戸市東灘区");
  assert.equal(cityOf("  大阪府 吹田市 江坂町 1-2-3"), "大阪府吹田市");
});

test("名前に市・町が入る市", () => {
  assert.equal(cityOf("三重県四日市市〇〇1-1"), "三重県四日市市");
  assert.equal(cityOf("東京都町田市〇〇1-1"), "東京都町田市");
  assert.equal(cityOf("千葉県市川市〇〇1-1"), "千葉県市川市");
  assert.equal(cityOf("新潟県十日町市〇〇1"), "新潟県十日町市");
});

test("都道府県から始まらない住所は出さない（番地まで出さないため）", () => {
  assert.equal(cityOf("1-2-3 Somewhere, Kita-ku, Kyoto"), undefined);
  assert.equal(cityOf("神戸市東灘区〇〇1丁目"), undefined);
  assert.equal(cityOf(""), undefined);
  assert.equal(cityOf(undefined), undefined);
});

test("番地・建物の名前は入らない", () => {
  for (const a of ["兵庫県神戸市東灘区〇〇1丁目2-3-401", "大阪府吹田市江坂町1-2-3 〇〇マンション101", "東京都北区上〇〇2丁目4-7"]) {
    const c = cityOf(a);
    assert.ok(c && !/[0-9０-９]/.test(c) && !c.includes("〇"), c);
  }
});

test("何か入っているか", () => {
  assert.equal(hasWorkInfo(undefined), false);
  assert.equal(hasWorkInfo({}), false);
  assert.equal(hasWorkInfo({ areas: "神戸" }), true);
});
