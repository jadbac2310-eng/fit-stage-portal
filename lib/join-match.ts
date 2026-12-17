import type { Customer } from "./customers-types";

/**
 * 入会フォームが届いたとき、もういる顧客（体験のときに作った人）を探す（2026-12-14 尚樹「入会でまた入力しても、体験とちゃんと紐づくように。二重に登録ならへんように」）。
 *
 * 探す順：
 *   1. メールが同じ
 *   2. 電話番号が同じ（数字だけで比べる。ハイフン・空白・+81 の違いは無視）
 *   3. 名前が同じ（半角・全角の空白は無視）で、メールが空か、まだ通い始めていない人（体験申し込み・審査中・体験のみ）
 * 2・3 は1人に決まるときだけ使う（同じ電話・同じ名前が2人以上なら、決めずに新しく作る）。退会の人は除く。
 *
 * 前（12/9）は「名前が同じで、メールが空」だけだった。同意の記録から体験を登録するときにスタッフがメールを入れて、
 * それが入会フォームのメールと違うと（打ち間違い・別のアドレス）、もう1人できてしまうため、電話と状況でも探す。
 */

export type JoinMatchBy = "email" | "phone" | "name";

export function normPhone(s?: string | null): string {
  let d = (s ?? "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\D/g, "");
  if (d.startsWith("81") && d.length >= 11) d = "0" + d.slice(2); // +81 90… → 090…
  return d.length >= 10 ? d : "";
}

export function normName(s?: string | null): string {
  return (s ?? "").replace(/[\s　]/g, "");
}

export function findJoinCustomer(
  customers: Customer[],
  input: { email?: string; phone?: string; fullName: string },
): { customer: Customer; by: JoinMatchBy } | null {
  const pool = customers.filter((c) => c.status !== "inactive");

  const email = (input.email ?? "").trim().toLowerCase();
  if (email) {
    // 同じメールが何人にも入っていることがある（2026-12-17 時点で19人が同じアドレス。メールの無いお客様に
    // 代わりのアドレスを入れていた）。その場合はメールでは決めず、電話・名前で探す（別の人に入会フォームの中身を
    // 書き込まないため）。
    const hits = customers.filter((c) => c.email?.trim().toLowerCase() === email);
    if (hits.length === 1) return { customer: hits[0], by: "email" };
  }

  const phone = normPhone(input.phone);
  if (phone) {
    const hits = pool.filter((c) => normPhone(c.phoneNumber) === phone);
    if (hits.length === 1) return { customer: hits[0], by: "phone" };
  }

  const name = normName(input.fullName);
  if (name) {
    const notStarted = (s: string) => s === "trial" || s === "pending" || s === "lost";
    const hits = pool.filter((c) => normName(c.fullName) === name && (!c.email?.trim() || notStarted(c.status)));
    if (hits.length === 1) return { customer: hits[0], by: "name" };
  }
  return null;
}
