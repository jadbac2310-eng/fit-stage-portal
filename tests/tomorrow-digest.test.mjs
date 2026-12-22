// 「明日の予定です」の並べ方と日付のテスト（2026-12-22）。ネットにはつながない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { formatDigest, tomorrowRange, digestRef } = await jiti.import("../lib/tomorrow-digest.ts");

test("日本時間の夜19時に呼ぶと、翌日の0時〜翌々日0時を読む", () => {
  const now = new Date("2026-12-22T10:00:00Z"); // 日本時間 12/22 19:00
  const r = tomorrowRange(now);
  assert.equal(r.date, "2026-12-23");
  assert.equal(r.fromIso, "2026-12-22T15:00:00.000Z");
  assert.equal(r.toIso, "2026-12-23T15:00:00.000Z");
  assert.equal(digestRef(r.date), "tomorrow-digest:2026-12-23");
});

test("終日を先に、あとは時刻順。場所があれば＠で付ける", () => {
  const text = formatDigest("2026-12-23", [
    { startAt: "2026-12-23T05:00:00Z", allDay: false, title: "A様 レッスン", location: "江坂店" },
    { startAt: "2026-12-23T00:30:00Z", allDay: false, title: "B様 体験" },
    { startAt: "2026-12-22T15:00:00Z", allDay: true, title: "研修" },
  ]);
  const lines = text.split("\n");
  assert.equal(lines[0], "📅 明日 12/23(水) の予定です（3件）");
  assert.equal(lines[1], "終日 研修");
  assert.equal(lines[2], "09:30 B様 体験");
  assert.equal(lines[3], "14:00 A様 レッスン＠江坂店");
});
