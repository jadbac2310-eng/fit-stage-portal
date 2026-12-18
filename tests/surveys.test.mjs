// お客さまアンケートの「計算だけ」の部分のテスト（ネット・DB につながない）。
// 走らせ方： npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const S = await jiti.import("../lib/surveys-types.ts");

// 日本時間で日時を作る
const jst = (y, mo, d, h, mi = 0) => new Date(Date.UTC(y, mo - 1, d, h - 9, mi));

test("体験のアンケートは、当日の20時から終わった体験に作る", () => {
  const start = jst(2026, 12, 18, 14).toISOString();
  assert.equal(S.trialSurveyDue(start, jst(2026, 12, 18, 19, 59)), false); // 20時より前
  assert.equal(S.trialSurveyDue(start, jst(2026, 12, 18, 20, 0)), true);
  const late = jst(2026, 12, 18, 21).toISOString();
  assert.equal(S.trialSurveyDue(late, jst(2026, 12, 18, 21, 30)), false); // まだ終わっていない
  assert.equal(S.trialSurveyDue(late, jst(2026, 12, 18, 22, 1)), true);
  // 前の日の送り忘れは、翌日の朝でも拾う。2日前は拾わない
  assert.equal(S.trialSurveyDue(start, jst(2026, 12, 19, 9)), true);
  assert.equal(S.trialSurveyDue(start, jst(2026, 12, 20, 9)), false);
});

test("月1回は毎月1日の10時から（逃したら2日・3日）", () => {
  assert.equal(S.monthlySurveyDue(jst(2027, 1, 1, 9)), false);
  assert.equal(S.monthlySurveyDue(jst(2027, 1, 1, 10)), true);
  assert.equal(S.monthlySurveyDue(jst(2027, 1, 3, 8)), true);
  assert.equal(S.monthlySurveyDue(jst(2027, 1, 4, 12)), false);
});

test("前の月は日本時間で数える（年またぎも）", () => {
  const p = S.previousMonth(jst(2027, 1, 1, 10));
  assert.equal(p.period, "2026-12");
  assert.equal(p.fromIso, "2026-11-30T15:00:00.000Z");
  assert.equal(p.toIso, "2026-12-31T15:00:00.000Z");
  // 日本時間の1日0時半（UTC では前の月の末）でも、前の月は先月
  assert.equal(S.previousMonth(jst(2027, 2, 1, 0, 30)).period, "2027-01");
});

test("答えを整える：知らない key・範囲外は捨て、英語の選択肢は日本語で保存", () => {
  const a = S.cleanAnswers("trial", {
    satisfaction: 5, length: "Too long", good_points: ["Clear explanations", "トレーナーの人柄", "嘘"],
    intensity: 9, comment: "  とても良かった ", hack: "x",
  });
  assert.deepEqual(a, { satisfaction: 5, length: "長い", good_points: ["説明が分かりやすい", "トレーナーの人柄"], comment: "とても良かった" });
  assert.equal(S.cleanAnswers("trial", { comment: "満足度なし" }), null); // 満足度は必須
  const m = S.cleanAnswers("monthly", { satisfaction: "2", nps: 10, referral: "Yes", trainer: 0 });
  assert.deepEqual(m, { satisfaction: 2, nps: 10, referral: "いる" });
  assert.equal(S.isLowScore(m), true);
  assert.equal(S.wantsReferral(m), true);
});

test("口コミのリンクは店舗ごと、出張・オンラインは江坂店", () => {
  assert.equal(S.reviewUrl("shonai"), "https://www.fitstage.jp/review/?store=shonai");
  assert.equal(S.reviewUrl(undefined), "https://www.fitstage.jp/review/?store=esaka");
});
