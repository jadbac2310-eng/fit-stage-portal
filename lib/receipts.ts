import { getPaymentById } from "./payments";
import { getCustomer } from "./customers";
import { addresseeSuffix, billingName, PROGRAM_LABEL } from "./invoices";
import { loadGroupInvoice } from "./invoice-render";
import {
  jaDate, jaMonth, jstToday, isYm, isYmd, receiptMethodFromPayment, receiptNumber,
  type ReceiptDefaults, type ReceiptKind,
} from "./receipts-types";

/**
 * 領収書の初期値（lib/receipts-types.ts）。
 * 入金（payment）：金額・受け取った日・支払い方法は入金の記録から。但し書きの中身（「回数券 8回」など）と
 *   日付は入金管理の画面の行から受け取る（どちらも画面で直せる文字なので、ここでは形だけ確かめる）。
 * 請求書（invoice）：請求先1つ・1か月分の合計。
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
  if (!isYm(opts.month)) return { error: "パラメータが不正です" };
  const loaded = await loadGroupInvoice(id, opts.month);
  if (!loaded) return { error: "顧客が見つかりません" };
  if (!(loaded.invoice.total > 0)) return { error: "金額が0円の請求書には、領収書は出せません" };
  const m = parseInt(opts.month.slice(5), 10);
  return {
    kind, id: loaded.biller.id,
    customerName: billingName(loaded.biller),
    suffix: addresseeSuffix(loaded.biller.customerType),
    amount: loaded.invoice.total,
    purpose: `${PROGRAM_LABEL}（${m}月分）`,
    dateLabel: jaMonth(opts.month),
    method: "銀行振込",
    issued: jstToday(),
    number: receiptNumber(kind, loaded.biller.id, opts.month),
  };
}
