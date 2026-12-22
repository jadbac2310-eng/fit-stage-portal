import { getTrialLesson } from "./trial-lessons";
import { getLesson } from "./lessons";
import { getCustomer } from "./customers";
import { isFctCustomer } from "./customers-types";
import { getAllPlans } from "./plans-master";
import { addresseeSuffix, deliveryLabel, invoiceFeesFromPlans } from "./invoices";
import { resolveTrialFee } from "./commissions";
import { englishOnsiteSinglePrice, onlineSinglePrice } from "./commissions-types";
import { courseToPaymentType, isFreeLesson } from "./lessons-types";
import { receiptNumber, type ReceiptDefaults, type ReceiptKind } from "./receipts-types";

/**
 * 1回分の領収書の初期値（2026-12-22 尚樹「領収書ボタンつけて」）。
 * 金額は請求書と同じ決め方（体験＝resolveTrialFee、都度＝この回の金額 → 顧客の都度単価 → 英語・オンラインの料金 → マスタ）。
 * 但し書きも請求書の品目と同じ（「健康増進プログラム利用料（出張）」）。画面で直せる。
 * 回数券・月額の回は、1回ごとには出さない（お金を受け取ったのは購入のとき）。
 */
export async function loadReceiptDefaults(kind: ReceiptKind, id: string): Promise<ReceiptDefaults | { error: string }> {
  if (kind === "trial") {
    const t = await getTrialLesson(id);
    if (!t) return { error: "体験が見つかりません。画面を読み込み直してください" };
    if (t.status === "cancelled") return { error: "キャンセルした回には、領収書は出せません" };
    const customer = await getCustomer(t.customerId);
    if (!customer) return { error: "顧客が見つかりません" };
    if (isFctCustomer(customer)) return { error: "FCT のお客さまの回は、FCT からお金が入るため領収書は出せません" };
    const fees = invoiceFeesFromPlans(await getAllPlans());
    const amount = resolveTrialFee(t, { lessonFees: fees.lessonFees, customers: [customer] });
    return {
      kind, id,
      customerName: customer.fullName,
      suffix: addresseeSuffix(customer.customerType),
      amount,
      purpose: deliveryLabel(t.deliveryMode),
      serviceDate: t.scheduledAt,
      number: receiptNumber(kind, id, t.scheduledAt),
    };
  }
  const l = await getLesson(id);
  if (!l) return { error: "レッスンが見つかりません。画面を読み込み直してください" };
  if (l.status === "cancelled") return { error: "キャンセルした回には、領収書は出せません" };
  if (courseToPaymentType(l.course) !== "single") {
    return { error: "回数券・月額の回は、1回ごとの領収書は出せません（お支払いは購入のときです）" };
  }
  if (isFreeLesson(l.course)) return { error: "無料の回には、領収書は出せません" };
  const customer = await getCustomer(l.customerId);
  if (!customer) return { error: "顧客が見つかりません" };
  if (isFctCustomer(customer)) return { error: "FCT のお客さまの回は、FCT からお金が入るため領収書は出せません" };
  const fees = invoiceFeesFromPlans(await getAllPlans());
  const amount = l.amount
    ?? customer.singleSessionPrice
    ?? englishOnsiteSinglePrice(customer, l)
    ?? onlineSinglePrice(customer, l)
    ?? fees.single;
  return {
    kind, id,
    customerName: customer.fullName,
    suffix: addresseeSuffix(customer.customerType),
    amount,
    purpose: deliveryLabel(l.deliveryMode),
    serviceDate: l.scheduledAt,
    number: receiptNumber(kind, id, l.scheduledAt),
  };
}
