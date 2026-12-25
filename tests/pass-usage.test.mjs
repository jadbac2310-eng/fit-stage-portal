// 回数券を「いつ使ったか」の並べ方（2026-12-25）
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const { buildPassUsageRows } = await jiti.import("../lib/session-passes-types.ts");

const L = (id, at, status, trainerName) => ({ id, scheduledAt: at, createdAt: "2026-12-01T00:00:00Z", status, trainerName });

test("日時の順に並び、キャンセルの回には何回目が付かない", () => {
  const rows = buildPassUsageRows([
    L("c", "2026-12-20T01:00:00Z", "scheduled", "坂根"),
    L("a", "2026-12-06T01:00:00Z", "completed", "坂根"),
    L("x", "2026-12-10T01:00:00Z", "cancelled"),
    L("b", "2026-12-13T01:00:00Z", "cancelled_same_day"),
  ]);
  assert.deepEqual(rows.map((r) => r.lessonId), ["a", "x", "b", "c"]);
  assert.deepEqual(rows.map((r) => r.ordinal), [1, undefined, 2, 3]);
  assert.equal(rows[0].trainerName, "坂根");
});

test("1件も無ければ空", () => {
  assert.deepEqual(buildPassUsageRows([]), []);
});
