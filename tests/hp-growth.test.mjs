// 月曜の「HP・集客部」の LINE：出す条件と言い方（2026-12-28）
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const { buildGrowthReport, buildGrowthMessage, usualClicks } = await jiti.import("../lib/hp-growth.ts");

const K = (key, position, impressions, clicks = 0) => ({ key, position, impressions, clicks, ctr: impressions ? (clicks / impressions) * 100 : 0 });
const P = (path, title, group, extra = {}) => ({
  url: "https://www.fitstage.jp" + path, path, title, group, clicks: 10, impressions: 500, ctr: 2, position: 8,
  prevClicks: 10, prevImpressions: 500, keywords: [], hiddenImpressions: 0, almost: [], weak: [], ...extra,
});
const O = (pages) => ({
  period: { from: "2026-11-30", to: "2026-12-27" }, totals: { clicks: 100, impressions: 5000, ctr: 2, position: 9 },
  prevTotals: { clicks: 90, impressions: 4800, ctr: 2, position: 9 }, daily: [], pages,
});

test("表示が少なくて0回でもふつうの言葉・ほかの店舗の地名・1語だけの言葉は出さない（12/28 に届いた3つ）", () => {
  const r = buildGrowthReport(O([
    P("/store/esaka/", "江坂店", "store", { weak: [K("パーソナルジム", 10.1, 34)] }),
    P("/store/sone-shiroyama/", "曽根城山店", "store", { weak: [K("江坂 パーソナルジム", 6.2, 36)] }),
    P("/store/shonai/", "庄内店", "store", { weak: [K("ジム", 6.2, 29)] }),
  ]));
  assert.equal(r.suggestions.length, 0);
  const m = buildGrowthMessage(r, "https://example.test/ai-office");
  assert.match(m, /今週は、急いで直す所はありません。/);
  assert.doesNotMatch(m, /タイトルと説明文/);
});

test("たくさん表示されているのに押されていない言葉は出す。何が起きているかと、何をするかを分けて書く", () => {
  const k = K("庄内 パーソナルジム", 4.2, 300, 2);
  assert.ok(usualClicks(k) >= 20);
  const r = buildGrowthReport(O([P("/store/shonai/", "庄内店", "store", { weak: [K("ジム", 6, 900), k] })]));
  assert.equal(r.suggestions.length, 1);
  assert.equal(r.suggestions[0].kind, "weak");
  const m = buildGrowthMessage(r, "https://example.test/ai-office");
  assert.match(m, /1\. 庄内店のページ/);
  assert.match(m, /「庄内 パーソナルジム」で探した人に 300回 出たのに、押されたのは 2回（平均4位。この順位なら 21回くらいがふつう）/);
  assert.match(m, /→ 検索結果に出る題名と紹介文を、押したくなる文に直す/);
});

test("ふつうに押されている言葉は出さない。2ページ目の言葉は30回以上表示されたものだけ", () => {
  const r = buildGrowthReport(O([
    P("/store/esaka/", "江坂店", "store", { weak: [K("江坂 パーソナルジム", 3, 200, 15)], almost: [K("江坂 ジム 個室", 14, 12)] }),
    P("/service/personal/", "出張パーソナル", "service", { almost: [K("出張 パーソナルトレーニング 大阪", 13.4, 80, 1)] }),
  ]));
  assert.deepEqual(r.suggestions.map((s) => [s.pagePath, s.kind]), [["/service/personal/", "almost"]]);
  assert.match(r.suggestions[0].what, /平均13位で、検索の2ページ目に出ている（80回 表示）/);
});

test("来た人が半分以下に減ったページは出す", () => {
  const r = buildGrowthReport(O([P("/price/", "料金", "other", { clicks: 4, prevClicks: 12 })]));
  assert.equal(r.suggestions[0].kind, "drop");
  assert.match(r.suggestions[0].text, /12回 → 4回 に減った。→ 順位が落ちていないか/);
});
