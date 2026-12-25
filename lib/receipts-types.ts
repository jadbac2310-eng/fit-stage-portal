/**
 * 領収書（2026-12-22 尚樹「領収書ボタンつけて」→「領収書請求書バラバラやったらやりにくない？」→ お金の画面にまとめる）。
 * - payment：入金管理で「入金済み」にした1件（回数券・入会金・体験・都度・月額）。金額・受け取った日・支払い方法は入金の記録から。
 * - group：入金の画面の、お客さま（請求のまとめ先）1つ・1か月分を1枚にまとめたもの。その月の分が全部入金済みのときだけ。
 *   （2026-12-25 尚樹「領収書と請求書ぐちゃぐちゃ」→ 領収書は「入金」の画面だけで作る。請求書の画面の領収書はやめた）
 * 画面（ブラウザ）からも読むので、サーバーの関数は入れない。
 */
export type ReceiptKind = "payment" | "group";

export interface ReceiptDefaults {
  kind: ReceiptKind;
  id: string;
  customerName: string;
  /** 様／御中 */
  suffix: string;
  amount: number;
  /** 但し書き（「〜として」の前の部分） */
  purpose: string;
  /** 表の「日付」の欄に出す字（「2026年12月22日」「2026年12月分」） */
  dateLabel: string;
  /** お支払い方法の初期値（RECEIPT_METHODS のどれか） */
  method: string;
  /** 発行日の初期値（YYYY-MM-DD） */
  issued: string;
  number: string;
}

/** お支払い方法の選択肢（空＝書かない） */
export const RECEIPT_METHODS = ["", "現金", "PayPay", "クレジットカード", "銀行振込"] as const;

export const RECEIPT_SUFFIXES = ["様", "御中"] as const;

/** 入金管理の支払い方法（lib/payments-types.ts の PAYMENT_METHODS）→ 領収書の書き方 */
export function receiptMethodFromPayment(method: string | null | undefined): string {
  if (!method) return "";
  if (method === "現金") return "現金";
  if (method === "振込") return "銀行振込";
  if (method.startsWith("カード")) return "クレジットカード";
  if (method.startsWith("PayPay")) return "PayPay";
  return "";
}

/** 日本時間の今日（YYYY-MM-DD） */
export function jstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 「2026年12月22日」 */
export function jaDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map((s) => parseInt(s, 10));
  return `${y}年${m}月${d}日`;
}

/** 「2026年12月分」 */
export function jaMonth(ym: string): string {
  const [y, m] = ym.split("-").map((s) => parseInt(s, 10));
  return `${y}年${m}月分`;
}

export function isYmd(s: string | null | undefined): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

export function isYm(s: string | null | undefined): s is string {
  return !!s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/**
 * 領収書の番号。同じものは何度作っても同じ番号になる（作り直しても別の領収書に見えないように）。
 * 入金は P-受け取った日-入金の記録の id の先頭6文字、まとめた領収書は G-年月-請求のまとめ先の id の先頭6文字。
 */
export function receiptNumber(kind: ReceiptKind, id: string, dateKey: string): string {
  return `${kind === "payment" ? "P" : "G"}-${dateKey.replace(/-/g, "")}-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

/** 画面から来た値を確かめる。おかしい値は null。空の値は初期値にする。 */
export function parseReceiptInput(p: {
  to?: string | null; suffix?: string | null; amount?: string | null; purpose?: string | null; method?: string | null; issued?: string | null;
}, fallback: { amount: number; purpose: string; suffix?: string; method?: string; issued?: string }): {
  to: string; suffix: string; amount: number; purpose: string; method: string; issued: string;
} | null {
  const to = (p.to ?? "").trim();
  if (to.length > 60) return null;
  const suffix = p.suffix ?? fallback.suffix ?? "様";
  if (!(RECEIPT_SUFFIXES as readonly string[]).includes(suffix)) return null;
  const amountRaw = (p.amount ?? "").replace(/[,\s円¥]/g, "");
  const amount = amountRaw === "" ? fallback.amount : Number(amountRaw);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) return null;
  const purpose = (p.purpose ?? "").trim() || fallback.purpose;
  if (purpose.length > 80) return null;
  const method = p.method ?? fallback.method ?? "";
  if (!(RECEIPT_METHODS as readonly string[]).includes(method)) return null;
  const issued = p.issued || fallback.issued || jstToday();
  if (!isYmd(issued)) return null;
  return { to, suffix, amount, purpose, method, issued };
}
