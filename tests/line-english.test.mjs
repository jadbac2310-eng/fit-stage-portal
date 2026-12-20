// ポータルの LINE を英語つきで送る（2026-12-20 尚樹「外人には英語でライン飛ばしてあげたい」）の並べ方のテスト。ネットにはつながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { bilingualMessages, needsTranslation, BILINGUAL_RULE } = await jiti.import("../lib/line-english.ts");

test("英語の下に日本語を並べて1通にする", () => {
  const out = bilingualMessages("Lesson tomorrow at 10:00", "明日 10:00 にレッスン");
  assert.equal(out.length, 1);
  assert.ok(out[0].startsWith("Lesson tomorrow at 10:00"));
  assert.ok(out[0].includes(BILINGUAL_RULE));
  assert.ok(out[0].endsWith("明日 10:00 にレッスン"));
});

test("長すぎるときは英語と日本語の2通に分ける", () => {
  const out = bilingualMessages("a".repeat(3000), "あ".repeat(3000));
  assert.equal(out.length, 2);
  assert.equal(out[0], "a".repeat(3000));
  assert.equal(out[1], "あ".repeat(3000));
});

test("日本語の字が無い知らせは訳さない", () => {
  assert.equal(needsTranslation("New trial booking https://example.com"), false);
  assert.equal(needsTranslation("体験の予約が入りました"), true);
});
