// 個人予定の色＝予定の種類。どの色にも名前（日本語・英語）がある（2026-12-28）
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const { EVENT_COLORS, EVENT_COLOR_NAME, normalizeColor } = await jiti.import("../lib/personal-events-types.ts");

test("どの色にも、日本語と英語の名前がある。名前は重ならない", () => {
  assert.deepEqual(Object.keys(EVENT_COLOR_NAME).sort(), [...EVENT_COLORS].sort());
  for (const c of EVENT_COLORS) { assert.ok(EVENT_COLOR_NAME[c][0]); assert.ok(EVENT_COLOR_NAME[c][1]); }
  assert.equal(new Set(EVENT_COLORS.map((c) => EVENT_COLOR_NAME[c][0])).size, EVENT_COLORS.length);
});

test("尚樹が決めた色：紺＝パーソナル・赤＝面談・紫＝体験・緑＝プライベート・桃＝研修", () => {
  assert.equal(EVENT_COLOR_NAME.blue[0], "パーソナル");
  assert.equal(EVENT_COLOR_NAME.red[0], "面談・ミーティング");
  assert.equal(EVENT_COLOR_NAME.purple[0], "体験レッスン");
  assert.equal(EVENT_COLOR_NAME.green[0], "プライベート");
  assert.equal(EVENT_COLOR_NAME.pink[0], "研修");
});

test("新しい色（やること・連絡）も保存できる。知らない色は紺になる", () => {
  assert.equal(normalizeColor("teal"), "teal");
  assert.equal(normalizeColor("orange"), "blue");
});
