import type { SearchOverview, PageReport, PageKeyword } from "./search-console-types";

/**
 * HP・集客部（AI部署の3つ目。2026-11-16 稼働）。
 *
 * サーチコンソールの数字（/seo と同じ getSearchOverview。28日 vs その前の28日）から、
 * 社長に「今週どこを直すと効くか」を3つまでに絞って出す。純粋関数。
 * HP を直すのは HP のセッション（社長の OK のあと）。ここは見つけて提案するだけ。
 *
 * 選び方：
 *   1. 10位以内なのに押されていない言葉 → title / 説明文を直せばすぐ効く
 *   2. 11〜20位の言葉 → 見出しと本文を足せば1ページ目に届く
 *   3. クリックが大きく減ったページ → 何か起きていないか見る
 * 店舗・サービスのページを優先する（記事は後ろ）。
 *
 * 2026-12-28 尚樹「毎回くるこれ、後半内容よくわからんな」で、出す条件と言い方を直した：
 *   - 表示が少なくて「0回でもふつう」の言葉は出さない（表示34回・10位で0回、のようなもの。
 *     その順位でふつう押される回数の目安が 3回に届かないものは、直しても変わらない）
 *   - 店舗のページに、ほかの店舗の地名の言葉は出さない（曽根城山店に「江坂 パーソナルジム」など）
 *   - 「ジム」のような1語だけの広い言葉は出さない
 *   - 「何が起きているか」と「→ 何をするか」を分けて、ふつうの言葉で書く
 * 出すものが無い週は「急いで直す所はありません」とだけ送る。
 */

export interface GrowthSuggestion {
  kind: "weak" | "almost" | "drop";
  pagePath: string;
  pageTitle: string;
  /** 何が起きているか */
  what: string;
  /** 何をするか */
  todo: string;
  /** 画面用（what → todo を1行に） */
  text: string;
}

export interface GrowthReport {
  period: { from: string; to: string };
  clicks: number;
  prevClicks: number;
  impressions: number;
  prevImpressions: number;
  /** 伸びたページ・落ちたページ（クリックの増減。上位2つずつ） */
  up: { title: string; diff: number }[];
  down: { title: string; diff: number }[];
  suggestions: GrowthSuggestion[];
}

const PRIORITY: Record<string, number> = { store: 0, service: 1, recruit: 2, en: 3, other: 4, blog: 5 };

/** その順位でふつう押される割合の目安（%。1〜10位）。細かい数字ではなく「0回でもおかしくないか」を見るためのもの */
const USUAL_CTR = [0, 28, 15, 10, 7, 5, 4, 3, 2.5, 2, 1.8];
/** ふつう押される回数の目安が、これに届かない言葉は出さない */
const MIN_USUAL_CLICKS = 3;
/** 11〜20位の言葉は、これ以上表示されているものだけ */
const ALMOST_MIN_SHOWN = 30;

export function usualClicks(k: { position: number; impressions: number }): number {
  const pos = Math.min(10, Math.max(1, Math.round(k.position)));
  return (k.impressions * USUAL_CTR[pos]) / 100;
}

/** 店舗のページと、その店舗の地名。ほかの店舗の地名だけの言葉は、そのページの提案に出さない */
const STORE_AREA: Record<string, string[]> = {
  "/store/esaka/": ["江坂"],
  "/store/shonai/": ["庄内"],
  "/store/sone-shiroyama/": ["曽根", "城山", "服部"],
};

function otherStoreWord(path: string, key: string): boolean {
  const own = Object.entries(STORE_AREA).find(([p]) => path.startsWith(p));
  if (!own) return false;
  if (own[1].some((w) => key.includes(w))) return false;
  return Object.entries(STORE_AREA).some(([p, words]) => p !== own[0] && words.some((w) => key.includes(w)));
}

/** 1語だけの広い言葉（「ジム」など）。題名に入れる・入れないの話にならない */
function tooBroad(key: string): boolean {
  const k = key.trim();
  return !/[\s　]/.test(k) && k.length <= 4;
}

function usable(p: PageReport, k: PageKeyword): boolean {
  return !otherStoreWord(p.path, k.key) && !tooBroad(k.key);
}

function pos(k: PageKeyword): string {
  return `平均${Math.round(k.position)}位`;
}

export function buildGrowthReport(o: SearchOverview, max = 3): GrowthReport | null {
  if (o.error || o.pages.length === 0) return null;
  const pages = [...o.pages].sort((a, b) => (PRIORITY[a.group] ?? 9) - (PRIORITY[b.group] ?? 9) || b.impressions - a.impressions);

  const suggestions: GrowthSuggestion[] = [];
  const used = new Set<string>();
  const push = (p: PageReport, kind: GrowthSuggestion["kind"], what: string, todo: string) => {
    if (suggestions.length >= max || used.has(p.path)) return;
    used.add(p.path);
    suggestions.push({ kind, pagePath: p.path, pageTitle: p.title, what, todo, text: `${what}。→ ${todo}` });
  };
  for (const p of pages) {
    const k = p.weak.find((x) => usable(p, x) && usualClicks(x) >= MIN_USUAL_CLICKS && x.clicks <= usualClicks(x) / 3);
    if (k) push(p, "weak",
      `「${k.key}」で探した人に ${k.impressions}回 出たのに、押されたのは ${k.clicks}回（${pos(k)}。この順位なら ${Math.round(usualClicks(k))}回くらいがふつう）`,
      "検索結果に出る題名と紹介文を、押したくなる文に直す");
  }
  for (const p of pages) {
    const k = p.almost.find((x) => usable(p, x) && x.impressions >= ALMOST_MIN_SHOWN);
    if (k) push(p, "almost",
      `「${k.key}」は ${pos(k)}で、検索の2ページ目に出ている（${k.impressions}回 表示）`,
      "このページに、この言葉で探す人への答えを足して、1ページ目を狙う");
  }
  for (const p of pages) {
    if (p.prevClicks >= 5 && p.clicks <= p.prevClicks * 0.5) push(p, "drop",
      `検索から来た人が ${p.prevClicks}回 → ${p.clicks}回 に減った`,
      "順位が落ちていないか、ページに問題が無いかを調べる");
  }

  const diffs = o.pages
    .map((p) => ({ title: p.title, diff: p.clicks - p.prevClicks }))
    .filter((d) => d.diff !== 0);
  return {
    period: o.period,
    clicks: o.totals.clicks,
    prevClicks: o.prevTotals.clicks,
    impressions: o.totals.impressions,
    prevImpressions: o.prevTotals.impressions,
    up: diffs.filter((d) => d.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 2),
    down: diffs.filter((d) => d.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 2),
    suggestions,
  };
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/** 週1回（月曜）に社長へ送る LINE の本文 */
export function buildGrowthMessage(r: GrowthReport, pageUrl: string): string {
  const lines = [
    `📈 HP・集客部より：今週の検索の報告（${r.period.from}〜${r.period.to}・前の28日と比べて）`,
    `検索から来た人 ${r.clicks}回（${signed(r.clicks - r.prevClicks)}）／検索に出た回数 ${r.impressions.toLocaleString("ja-JP")}回（${signed(r.impressions - r.prevImpressions)}）`,
  ];
  if (r.up.length) lines.push(`来た人が増えたページ：${r.up.map((u) => `${u.title} ${signed(u.diff)}`).join("、")}`);
  if (r.down.length) lines.push(`来た人が減ったページ：${r.down.map((u) => `${u.title} ${signed(u.diff)}`).join("、")}`);
  if (r.suggestions.length) {
    lines.push("", "■ 今週、直すと効きそうな所");
    r.suggestions.forEach((s, i) => lines.push(`${i + 1}. ${s.pageTitle}のページ`, `　${s.what}`, `　→ ${s.todo}`));
    lines.push("", "直してほしいものがあれば、Claude に「今週の提案の1番をやって」のように伝えてください。");
  } else {
    lines.push("", "■ 今週、直すと効きそうな所", "今週は、急いで直す所はありません。");
  }
  lines.push("", `▶ AI部署で見る\n${pageUrl}`);
  return lines.join("\n");
}
