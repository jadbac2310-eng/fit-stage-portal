import { getPaymentById } from "./payments";
import { getCustomer } from "./customers";
import { addresseeSuffix, billingName, PROGRAM_LABEL } from "./invoices";
import { loadMonthReceivables } from "./receivables-load";
import {
  jaDate, jaMonth, jstToday, isYm, isYmd, receiptMethodFromPayment, receiptNumber,
  type ReceiptDefaults, type ReceiptKind,
} from "./receipts-types";

/**
 * 領収書の初期値（lib/receipts-types.ts）。
 * 入金（payment）：金額・受け取った日・支払い方法は入金の記録から。但し書きの中身（「回数券 8回」など）と
 *   日付は入金管理の画面の行から受け取る（どちらも画面で直せる文字なので、ここでは形だけ確かめる）。
 * まとめた領収書（group）：入金の画面の、お客さま（請求のまとめ先）1つ・1か月分の入金の合計。
 */
export async function loadReceiptDefaults(
  kind: ReceiptKind, id: string, opts: { month?: string | null; label?: string | null; date?: string | null } = {},
): Promise<ReceiptDefaults | { error: string }> {
  if (kind === "payment") {
    const pay = await getPaymentById(id);
    if (!pay) return { error: "入金の記録が見つかりません。画面を読み込み直してください" };
    if (!(pay.amount > 0)) return { error: "金額が0円の入金には、領収書は出せません" };
    const customer = pay.customerId ? await getCustomer(pay.customerId) : null;
    const label = (opts.label ?? "").trim().slice(0, 40);
    const purpose = pay.sourceType === "enrollment_fee" ? "入会金" : label ? `${PROGRAM_LABEL}（${label}）` : PROGRAM_LABEL;
    const date = isYmd(opts.date) ? opts.date : pay.paidAt ?? jstToday();
    const issued = isYmd(pay.paidAt) ? pay.paidAt : jstToday();
    return {
      kind, id,
      customerName: customer?.fullName ?? "",
      suffix: customer ? addresseeSuffix(customer.customerType) : "様",
      amount: pay.amount,
      purpose,
      dateLabel: jaDate(date),
      method: receiptMethodFromPayment(pay.method),
      issued,
      number: receiptNumber(kind, pay.id, issued),
    };
  }
  // まとめた領収書：お客さま（請求のまとめ先）1つ・1か月分。全部入金済みのときだけ
  if (!isYm(opts.month)) return { error: "パラメータが不正です" };
  const { receivables, billerMap, billers } = await loadMonthReceivables(opts.month);
  const biller = billers.get(id);
  if (!biller) return { error: "顧客が見つかりません" };
  const items = receivables.filter((r) => (billerMap[r.customerId]?.id ?? r.customerId) === id);
  if (items.length === 0) return { error: "この月の売上がありません" };
  if (items.some((r) => !r.payment)) return { error: "まだ入金していない分があります。全部「入金済み」にしてから作ってください" };
  const amount = items.reduce((s, r) => s + (r.payment?.amount ?? r.amount), 0);
  if (!(amount > 0)) return { error: "金額が0円のときは、領収書は出せません" };
  const methods = new Set(items.map((r) => receiptMethodFromPayment(r.payment?.method)));
  const paidDates = items.map((r) => r.payment?.paidAt).filter((d): d is string => isYmd(d)).sort();
  const m = parseInt(opts.month.slice(5), 10);
  return {
    kind, id: biller.id,
    customerName: billingName(biller),
    suffix: addresseeSuffix(biller.customerType),
    amount,
    // 入会金も入っているときは「ほか」を付ける
    purpose: `${PROGRAM_LABEL}${items.some((r) => r.sourceType === "enrollment_fee") ? "ほか" : ""}（${m}月分）`,
    dateLabel: jaMonth(opts.month),
    method: methods.size === 1 ? [...methods][0] : "",
    issued: paidDates.at(-1) ?? jstToday(),
    number: receiptNumber(kind, biller.id, opts.month),
  };
}
