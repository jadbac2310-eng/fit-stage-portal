// 請求書の一覧で、請求先ごとに「いまどこまで進んだか」を1つに決める（2027-01-02 尚樹「入金済みと完了の使い分けが分からない」）。
// 前は「入金済み」の印と「完了」のボタンが並んでいて、どちらを見ればよいか分からなかった。
// DB にはつながない（テスト: tests/invoice-step.test.mjs）。

export type InvoiceStep = "send" | "wait" | "done";

/**
 * - done：入金が全部済んでいる（または請求が0円）。もう何もしなくてよい
 * - wait：請求書は送った。入金を待っている
 * - send：まだ送っていない
 */
export function invoiceStep(v: {
  total: number;
  pay?: "paid" | "partial" | "unpaid";
  /** 「送った」の印（LINE・手渡しなど、手で付けたもの。表は invoice_done） */
  marked: boolean;
  /** ポータルからメールで送った記録がある（送れたか確かめられていないものは数えない） */
  mailed: boolean;
}): InvoiceStep {
  if (v.total <= 0 || v.pay === "paid") return "done";
  return v.marked || v.mailed ? "wait" : "send";
}
