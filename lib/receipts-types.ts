export type ReceiptKind = "trial" | "lesson";

export interface ReceiptDefaults {
  kind: ReceiptKind;
  id: string;
  customerName: string;
  /** 様／御中 */
  suffix: string;
  amount: number;
  /** 但し書き（「〜として」の前の部分） */
  purpose: string;
  /** 実施日（ISO） */
  serviceDate: string;
  number: string;
}

/** お支払い方法の選択肢（空＝書かない） */
export const RECEIPT_METHODS = ["", "現金", "PayPay", "クレジットカード", "銀行振込"] as const;

export const RECEIPT_SUFFIXES = ["様", "御中"] as const;

/** 日本時間の YYYYMMDD */
export function jstYmd(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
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

/**
 * 領収書の番号。同じ回は何度出しても同じ番号になる（出し直しても別の領収書に見えないように）。
 * 体験は T、レッスンは L ＋ 実施日 ＋ その回の id の先頭6文字。
 */
export function receiptNumber(kind: ReceiptKind, id: string, scheduledAtIso: string): string {
  return `${kind === "trial" ? "T" : "L"}-${jstYmd(scheduledAtIso)}-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

/** 画面から来た値を確かめる。おかしい値は null。 */
export function parseReceiptInput(p: {
  to?: string | null; suffix?: string | null; amount?: string | null; purpose?: string | null; method?: string | null; issued?: string | null;
}, fallback: { amount: number; purpose: string }): {
  to: string; suffix: string; amount: number; purpose: string; method: string; issued: string;
} | null {
  const to = (p.to ?? "").trim();
  if (to.length > 60) return null;
  const suffix = p.suffix ?? "様";
  if (!(RECEIPT_SUFFIXES as readonly string[]).includes(suffix)) return null;
  const amountRaw = (p.amount ?? "").replace(/[,\s円¥]/g, "");
  const amount = amountRaw === "" ? fallback.amount : Number(amountRaw);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) return null;
  const purpose = (p.purpose ?? "").trim() || fallback.purpose;
  if (purpose.length > 80) return null;
  const method = p.method ?? "";
  if (!(RECEIPT_METHODS as readonly string[]).includes(method)) return null;
  const issued = p.issued ?? jstToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issued) || Number.isNaN(Date.parse(issued))) return null;
  return { to, suffix, amount, purpose, method, issued };
}
