/**
 * 領収書を作れる人（2026-12-22 尚樹「領収書ボタンつけて」→「アイミもできるように」）。
 * 管理者（代表など）と、ここに id を書いた人。金額が出る画面なので、広げるときは尚樹に確かめる。
 * 画面（ブラウザ）からも読むので、サーバーの関数は入れない。
 */
export const RECEIPT_ISSUER_IDS: readonly string[] = [
  "f8f24131-e149-47bb-99d1-cff42d8f9640", // 野口愛美
];

/**
 * 回数券を足せる人（2026-12-23 尚樹「回数券トレーナーはたせない。あいみかおれ」）＝管理者と野口さん（領収書を作れる人と同じ）。
 * 野口さんは料金表のボタンから選ぶだけ（金額はサーバーが決める）。直す・消すは管理者だけ。
 */
export function canAddSessionPass(member: { id: string; isAdmin?: boolean } | null | undefined): boolean {
  return canIssueReceipt(member);
}

export function canIssueReceipt(member: { id: string; isAdmin?: boolean } | null | undefined): boolean {
  if (!member) return false;
  return !!member.isAdmin || RECEIPT_ISSUER_IDS.includes(member.id);
}
