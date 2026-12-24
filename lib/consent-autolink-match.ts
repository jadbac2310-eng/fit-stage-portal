/**
 * 届いた同意・カウンセリングシートを、もう登録してある体験に自動でつなぐときの見分け（計算だけ。2026-12-24）。
 * 尚樹「カウンセリングシートとか入力してもらってからの流れがやりにくい」。
 *
 * つなぐのは「電話番号かメールが同じ顧客」の体験が、ちょうど1件（1人）に決まるときだけ。
 * 名前だけが同じ人にはつながない（同じ名前の別の人につなぐと取り返しがつかないため）。
 * 2件以上に当たったときも、つながない（同意の記録の画面で人が選ぶ）。
 */

/** 電話番号を比べる形にする：数字だけ、+81 / 81 で始まれば 0 に。10けた未満は比べない（空を返す） */
export function phoneKey(v: string | null | undefined): string {
  let d = (v ?? "").replace(/[^\d]/g, "");
  if (d.startsWith("81") && d.length >= 11) d = `0${d.slice(2)}`;
  return d.length >= 10 ? d : "";
}

export function emailKey(v: string | null | undefined): string {
  const e = (v ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
}

export interface AutoLinkCandidate {
  trialId: string;
  who: "main" | "pair";
  customerId: string;
  phone?: string | null;
  email?: string | null;
}

/** 当たった1件。無い・2件以上なら null */
export function pickAutoLinkTarget(
  record: { phoneNumber?: string | null; email?: string | null },
  candidates: AutoLinkCandidate[],
): AutoLinkCandidate | null {
  const p = phoneKey(record.phoneNumber);
  const e = emailKey(record.email);
  if (!p && !e) return null;
  const hits = candidates.filter((c) => (p !== "" && phoneKey(c.phone) === p) || (e !== "" && emailKey(c.email) === e));
  return hits.length === 1 ? hits[0] : null;
}
