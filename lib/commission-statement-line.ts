/**
 * コミッション明細を LINE で送るときの文（2026-12-25 尚樹「公式 LINE で明細と文章を送ってる。自動化できる？」→「ボタンで」）。
 *
 * LINE の Messaging API は PDF のファイルを送れないので、「文＋明細の PDF を開くリンク」の形にする。
 * 文は、尚樹がそれまで手で送っていたものと同じ中身。画面とテストからも読むので、DB を読むものは置かない。
 */

/** 送れるかどうか。ok＝送れる／noLine＝LINE を連携していない／noLogin＝ポータルのログインが無い（リンクを開けない） */
export type StatementLineState = "ok" | "noLine" | "noLogin";

export const STATEMENT_LINE_STATE_NOTE: Record<Exclude<StatementLineState, "ok">, string> = {
  noLine: "LINE未連携",
  noLogin: "ログインなし",
};

/** その人に LINE で明細を送れるか（箱・明細の一覧・1人ぶんの明細の画面・送る処理で同じ決め方） */
export function statementLineStateOf(m: { lineUserId?: string | null; lineNotify?: boolean | null; email?: string | null; authUserId?: string | null }): StatementLineState {
  if (!m.lineUserId || m.lineNotify === false) return "noLine";
  if (!(m.email && m.authUserId)) return "noLogin";
  return "ok";
}

/** 明細の PDF のパス（本人か管理者だけが開ける） */
export function statementPdfPath(memberId: string, month: string): string {
  return `/commissions/statement/print/pdf?member=${memberId}&month=${month}`;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

/** "2026-11-25" → "11/25(水)" */
export function mdWeek(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}/${d}(${WEEK[w]})`;
}

/**
 * 送る文。振込が済んでいる（印がある・振込日が今日か過ぎた）なら「お振込みしております」、
 * これからなら「○/○ にお振込みします」。
 */
export function buildStatementLineText(a: {
  /** 対象月 YYYY-MM */
  month: string;
  payable: number;
  /** 振込日 YYYY-MM-DD */
  payDate: string;
  /** 「振込済」の印が付いているか */
  paid: boolean;
  /** 今日 YYYY-MM-DD（日本時間） */
  today: string;
  /** 明細を開くリンク */
  link: string;
}): string {
  const [y, m] = a.month.split("-").map(Number);
  const thisYear = Number(a.today.slice(0, 4));
  const monthLabel = y === thisYear || (y === thisYear - 1 && m === 12) ? `${m}月分` : `${y}年${m}月分`;
  const done = a.paid || a.payDate <= a.today;
  const transfer = done
    ? "報酬は、坂根個人のみずほ銀行口座から直接お振込みしておりますので、振込手数料220円は差し引かず、全額でお振込みしております。"
    : `報酬は、${mdWeek(a.payDate)} に、坂根個人のみずほ銀行口座から直接お振込みします。振込手数料220円は差し引かず、全額でお振込みします。`;
  return [
    "お疲れ様です。",
    "",
    `${monthLabel}のコミッション明細をお送りします。`,
    "",
    `お支払い額：¥${a.payable.toLocaleString("ja-JP")}`,
    `お振込み日：${mdWeek(a.payDate)}`,
    "",
    transfer,
    "",
    "明細とあわせてご確認よろしくお願いいたします。",
    "",
    "▶ 明細（PDF）を開く",
    a.link,
  ].join("\n");
}
