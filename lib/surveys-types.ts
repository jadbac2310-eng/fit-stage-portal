/**
 * お客さまアンケート（2026-12-18 尚樹「体験後と月に一回送るアンケート、システム化したい」）の質問と、
 * DB に触らない計算（純粋関数）。質問は 2026-12-18 に尚樹が候補から選んだもの（体験 10問・月1回 10問）。
 *
 * 質問を変えるときは、ここだけ直す（回答のページ・ポータルの一覧・集計がここを読む）。
 * 答えは customer_surveys.answers に { 質問のkey: 値 } で保存する。満足度・すすめたい度・担当の評価は
 * 集計のために別の列（satisfaction / nps / trainer_score）にも入れる。
 */

export type SurveyKind = "trial" | "monthly";
export type SurveyLang = "ja" | "en";
export type StoreKey = "esaka" | "shonai" | "sone-shiroyama";

type Txt = { ja: string; en: string };

export type SurveyQuestion =
  | { key: string; type: "scale"; min: number; max: number; label: Txt; low: Txt; high: Txt; required?: boolean }
  | { key: string; type: "choice"; label: Txt; options: Txt[]; required?: boolean }
  | { key: string; type: "multi"; label: Txt; options: Txt[] }
  | { key: string; type: "text"; label: Txt; placeholder?: Txt };

const t = (ja: string, en: string): Txt => ({ ja, en });

const INTENSITY: Omit<Extract<SurveyQuestion, { type: "scale" }>, "key" | "label"> = {
  type: "scale", min: 1, max: 5,
  low: t("楽すぎる", "Too easy"), high: t("きつすぎる", "Too hard"),
};

export const TRIAL_QUESTIONS: SurveyQuestion[] = [
  { key: "satisfaction", type: "scale", min: 1, max: 5, required: true,
    label: t("体験レッスンには、どれくらい満足されましたか？", "How satisfied were you with your trial session?"),
    low: t("不満", "Not satisfied"), high: t("とても満足", "Very satisfied") },
  { key: "expectation", type: "choice",
    label: t("受ける前の期待と比べて、いかがでしたか？", "Compared with what you expected, how was it?"),
    options: [t("期待以上", "Better than expected"), t("期待どおり", "As expected"), t("期待以下", "Below expectations")] },
  { key: "length", type: "choice",
    label: t("60分の長さは、いかがでしたか？", "How was the 60-minute length?"),
    options: [t("ちょうどよい", "Just right"), t("短い", "Too short"), t("長い", "Too long")] },
  { key: "good_points", type: "multi",
    label: t("良かった点を選んでください（いくつでも）", "What did you like? (choose any)"),
    options: [
      t("説明が分かりやすい", "Clear explanations"), t("きつさがちょうどよい", "The right intensity"),
      t("トレーナーの人柄", "The trainer's personality"), t("場所・個室", "The place / private room"),
      t("自宅で受けられる", "Training at home"), t("その他", "Other"),
    ] },
  { key: "intensity", ...INTENSITY,
    label: t("トレーニングのきつさは、いかがでしたか？", "How hard was the training?") },
  { key: "clarity", type: "scale", min: 1, max: 5,
    label: t("トレーナーの説明は、分かりやすかったですか？", "Were the trainer's explanations easy to understand?"),
    low: t("分かりにくい", "Hard to follow"), high: t("とても分かりやすい", "Very clear") },
  { key: "listened", type: "scale", min: 1, max: 5,
    label: t("体の状態や目標を、しっかり聞いてもらえましたか？", "Did we listen properly to your goals and how your body feels?"),
    low: t("聞いてもらえなかった", "Not really"), high: t("しっかり聞いてもらえた", "Very well") },
  { key: "source", type: "choice",
    label: t("FIT STAGE を知ったきっかけは？", "How did you find FIT STAGE?"),
    options: [
      t("Google 検索", "Google search"), t("Google マップ", "Google Maps"), t("Instagram", "Instagram"),
      t("ご紹介", "Recommendation"), t("ChatGPT など AI", "ChatGPT or another AI"), t("その他", "Other"),
    ] },
  { key: "booking_issue", type: "text",
    label: t("ご予約から当日までで、分かりにくかったことはありましたか？", "Was anything unclear between booking and the session?") },
  { key: "comment", type: "text",
    label: t("ご意見・ご感想をご自由にお書きください", "Any other comments") },
];

export const MONTHLY_QUESTIONS: SurveyQuestion[] = [
  { key: "satisfaction", type: "scale", min: 1, max: 5, required: true,
    label: t("先月のレッスンには、どれくらい満足されていますか？", "How satisfied were you with your sessions last month?"),
    low: t("不満", "Not satisfied"), high: t("とても満足", "Very satisfied") },
  { key: "nps", type: "scale", min: 0, max: 10,
    label: t("ご家族やご友人に、FIT STAGE をすすめたいと思いますか？", "How likely are you to recommend FIT STAGE to family or friends?"),
    low: t("すすめない", "Not likely"), high: t("ぜひすすめたい", "Very likely") },
  { key: "body_change", type: "scale", min: 1, max: 5,
    label: t("体の変化を感じていますか？", "Do you feel changes in your body?"),
    low: t("感じない", "Not at all"), high: t("とても感じる", "Very much") },
  { key: "goal", type: "scale", min: 1, max: 5,
    label: t("目標に近づいている実感はありますか？", "Do you feel you are getting closer to your goal?"),
    low: t("ない", "Not at all"), high: t("とてもある", "Very much") },
  { key: "trainer", type: "scale", min: 1, max: 5,
    label: t("担当トレーナーの説明や対応は、いかがですか？", "How are your trainer's explanations and support?"),
    low: t("よくない", "Poor"), high: t("とてもよい", "Excellent") },
  { key: "intensity", ...INTENSITY,
    label: t("メニューのきつさは、いかがですか？", "How hard are your sessions?") },
  { key: "trainer_pref", type: "choice",
    label: t("担当トレーナーについて、ご希望はありますか？", "Any preference about your trainer?"),
    options: [t("今の担当のままがいい", "Keep my current trainer"), t("ほかのトレーナーも試してみたい", "I'd like to try another trainer"), t("どちらでもよい", "No preference")] },
  { key: "contact_ease", type: "scale", min: 1, max: 5,
    label: t("ご予約やご連絡は、しやすいですか？", "Is it easy to book and contact us?"),
    low: t("しにくい", "Difficult"), high: t("とてもしやすい", "Very easy") },
  { key: "referral", type: "choice",
    label: t("一緒に受けたい方や、ご紹介したい方はいますか？", "Is there someone who would like to train with you, or whom you'd like to introduce?"),
    options: [t("いる", "Yes"), t("いない", "No")] },
  { key: "comment", type: "text",
    label: t("ご意見・ご感想をご自由にお書きください", "Any other comments") },
];

export function questionsFor(kind: SurveyKind): SurveyQuestion[] {
  return kind === "trial" ? TRIAL_QUESTIONS : MONTHLY_QUESTIONS;
}

export type SurveyAnswers = Record<string, number | string | string[]>;

/**
 * お客様から届いた答えを、質問の形に合わせて整える（知らない key・範囲外の値・長すぎる文は捨てる）。
 * 選択肢は日本語の文で保存する（英語の画面で答えても、ポータルでは日本語で読める）。
 * 満足度が無いときは null（必須）。
 */
export function cleanAnswers(kind: SurveyKind, raw: Record<string, unknown>): SurveyAnswers | null {
  const out: SurveyAnswers = {};
  for (const q of questionsFor(kind)) {
    const v = raw[q.key];
    if (v === undefined || v === null || v === "") continue;
    if (q.type === "scale") {
      const n = typeof v === "number" ? v : Number(v);
      if (Number.isInteger(n) && n >= q.min && n <= q.max) out[q.key] = n;
    } else if (q.type === "choice") {
      const hit = q.options.find((o) => o.ja === v || o.en === v);
      if (hit) out[q.key] = hit.ja;
    } else if (q.type === "multi") {
      const arr = Array.isArray(v) ? v : [v];
      const hits = q.options.filter((o) => arr.includes(o.ja) || arr.includes(o.en)).map((o) => o.ja);
      if (hits.length) out[q.key] = hits;
    } else if (typeof v === "string" && v.trim()) {
      out[q.key] = v.trim().slice(0, 1000);
    }
  }
  return typeof out.satisfaction === "number" ? out : null;
}

/** 選んだ答えを、画面の言葉にする（保存は日本語なので、英語の画面のときだけ置きかえる） */
export function optionLabel(q: SurveyQuestion, saved: string, lang: SurveyLang): string {
  if (lang === "ja" || (q.type !== "choice" && q.type !== "multi")) return saved;
  return q.options.find((o) => o.ja === saved)?.en ?? saved;
}

/** 低い点のときに知らせる（満足度が2以下） */
export function isLowScore(a: SurveyAnswers): boolean {
  return typeof a.satisfaction === "number" && a.satisfaction <= 2;
}

/** 「ご紹介したい方がいる」 */
export function wantsReferral(a: SurveyAnswers): boolean {
  return a.referral === "いる";
}

/** 前の月（日本時間）'YYYY-MM' と、その月の始まり・終わり（UTC の ISO） */
export function previousMonth(now: Date): { period: string; fromIso: string; toIso: string } {
  const jst = new Date(now.getTime() + 9 * 3600 * 1000);
  let y = jst.getUTCFullYear(), m = jst.getUTCMonth(); // 今月（0始まり）
  const toIso = new Date(Date.UTC(y, m, 1) - 9 * 3600 * 1000).toISOString();
  m -= 1; if (m < 0) { m = 11; y -= 1; }
  const fromIso = new Date(Date.UTC(y, m, 1) - 9 * 3600 * 1000).toISOString();
  return { period: `${y}-${String(m + 1).padStart(2, "0")}`, fromIso, toIso };
}

/** 日本時間の時（0〜23）と日（1〜31） */
export function jstHourDay(now: Date): { hour: number; day: number } {
  const jst = new Date(now.getTime() + 9 * 3600 * 1000);
  return { hour: jst.getUTCHours(), day: jst.getUTCDate() };
}

/**
 * 体験のアンケートを今作るか（体験の当日の夜）。
 * 20時を過ぎてから、終わった体験（開始から60分たったもの）に送る。20時より前は、前の日の体験の送り忘れだけ拾う。
 */
export function trialSurveyDue(scheduledAtIso: string, now: Date): boolean {
  const start = new Date(scheduledAtIso).getTime();
  if (!Number.isFinite(start)) return false;
  if (start + 60 * 60 * 1000 > now.getTime()) return false;            // まだ終わっていない
  if (now.getTime() - start > 40 * 3600 * 1000) return false;          // 古すぎる（前の日まで）
  const dayOf = (ms: number) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const today = dayOf(now.getTime());
  if (dayOf(start) < today) return true;                               // 前の日の送り忘れ
  return jstHourDay(now).hour >= 20;                                   // 当日は20時から
}

/** 月1回のアンケートを今作るか（毎月1日の10時から。1日を逃したら2日・3日でも作る） */
export function monthlySurveyDue(now: Date): boolean {
  const { hour, day } = jstHourDay(now);
  return (day === 1 && hour >= 10) || day === 2 || day === 3;
}

/** 口コミのリンク（HP の口コミのページ。店舗を選んだ状態で開く。出張・オンラインは江坂店） */
export function reviewUrl(store?: StoreKey | null): string {
  return `https://www.fitstage.jp/review/?store=${store ?? "esaka"}`;
}

export function isEmail(s: string | null | undefined): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((s ?? "").trim());
}
