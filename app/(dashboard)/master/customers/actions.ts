"use server";
import { localizeError } from "@/lib/run-action";

import { revalidatePath } from "next/cache";
import { addCustomer, updateCustomer, deleteCustomer, getCustomer } from "@/lib/customers";
import { requireAdmin, requireReception } from "@/lib/members";
import { logActivity } from "@/lib/activity-logs";
import { normalizeTiers } from "@/lib/session-tiers-types";
import { STATUS_LABEL, FCT_SALES_VALUE, toPaymentDueMonth, isValidInvoiceSendDay, type CustomerStatus, type CustomerType, type SalesChannel } from "@/lib/customers-types";

/**
 * 担当営業のプルダウンは「自社の営業」と「FCT」を1つの欄にまとめている。
 * FCT を選んだときは自社の担当営業は付かない（FCTが連れてきてくれたお客さま）。
 */
function readSales(formData: FormData): { salesMemberId: string | null; salesChannel: SalesChannel } {
  const raw = (formData.get("salesMemberId") as string)?.trim() || "";
  if (raw === FCT_SALES_VALUE) return { salesMemberId: null, salesChannel: "fct" };
  return { salesMemberId: raw || null, salesChannel: "own" };
}

/** 1〜31 の日付として読めれば数値、それ以外は null */
function readDay(formData: FormData, name: string): number | null {
  const raw = (formData.get(name) as string)?.trim();
  const n = raw ? parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 31 ? n : null;
}

/** 請求書の送付日。1〜31 のほか、月末のN日前（-1〜-7）も受ける */
function readSendDay(formData: FormData): number | null {
  const raw = (formData.get("invoiceSendDay") as string)?.trim();
  const n = raw ? parseInt(raw, 10) : NaN;
  return isValidInvoiceSendDay(n) ? n : null;
}

/**
 * 請求設定をフォームから読む。
 *
 * 新規登録と編集で同じ関数を使う。別々に書いていたせいで、
 * 新規登録のときだけ「請求まとめ先」が読まれず、黙って捨てられていた。
 */
function readBilling(formData: FormData) {
  // 段階単価はJSONで送られてくる。壊れていても保存を止めず、normalizeTiers で安全な形にする
  let sessionTiers: { fromCount: number; unitPrice: number }[] = [];
  try {
    sessionTiers = normalizeTiers(JSON.parse((formData.get("sessionTiers") as string) || "[]"));
  } catch { sessionTiers = []; }

  return {
    billingName:         (formData.get("billingName") as string)?.trim() || null,
    billingToCustomerId: (formData.get("billingToCustomerId") as string)?.trim() || null,
    sessionTiers:        sessionTiers.length > 0 ? sessionTiers : null,
    billingCutoffDay:    readDay(formData, "billingCutoffDay"),
    invoiceSendDay:      readSendDay(formData),
    // 支払期限ルール（例: 翌月末 / 当月末 / 翌月25日）
    paymentDueMonth:     toPaymentDueMonth(formData.get("paymentDueMonth")),
    paymentDueDay:       readDay(formData, "paymentDueDay"),
    // 請求書の明細を税抜で出すか（法人向け）、メールの宛名（ご担当者名）
    invoiceTaxExcluded:  formData.get("invoiceTaxExcluded") === "on",
    billingContactName:  (formData.get("billingContactName") as string)?.trim() || null,
  };
}

/** レッスンの基本の長さ（分）。空・おかしな値は「未設定（60分）」 */
function readLessonMinutes(formData: FormData): number | null {
  const n = parseInt(String(formData.get("lessonMinutes") ?? "").trim(), 10);
  return Number.isFinite(n) && n >= 15 && n <= 300 ? n : null;
}

export type CustomerActionResult = { ok: true } | { ok: false; error: string };

// Supabase のエラーは Error インスタンスではなくプレーンオブジェクト（message/code/details/hint）。
// 本当の原因が分かるように可能な限り中身を取り出す。
function errMessage(e: unknown, fallback: string): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object") {
    const o = e as { message?: string; code?: string; details?: string; hint?: string };
    const parts = [o.message, o.details, o.hint].filter(Boolean);
    if (parts.length) return `${parts.join(" / ")}${o.code ? `（${o.code}）` : ""}`;
  }
  return fallback;
}

/** 英語の出張の料金を使い始める日。チェックが無ければ null（日本語の料金） */
function readEnglishPriceFrom(formData: FormData): string | null {
  if (formData.get("englishPrice") !== "on") return null;
  const d = (formData.get("englishPriceFrom") as string | null)?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  // 日付が空なら、今日（日本時間）から
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function createCustomerAction(formData: FormData): Promise<CustomerActionResult> {
  try {
    // 管理者と受付の担当（サム・野口）。受付の担当は単価・請求・顧客区分を入れられない（入れても無視して、あとで管理者が決める）
    const me = await requireReception();
    const fullName         = (formData.get("fullName")         as string)?.trim();
    const email            = (formData.get("email")            as string)?.trim() || undefined;
    const dateOfBirth      = (formData.get("dateOfBirth")      as string)?.trim() || undefined;
    const address          = (formData.get("address")          as string)?.trim() || undefined;
    const phoneNumber      = (formData.get("phoneNumber")      as string)?.trim() || undefined;
    const desiredStartDate = (formData.get("desiredStartDate") as string)?.trim() || undefined;
    const customerType     = ((formData.get("customerType") as string)?.trim() || "individual") as CustomerType;
    const note             = (formData.get("note")             as string)?.trim() || undefined;
    const sspRaw           = (formData.get("singleSessionPrice") as string)?.trim();
    const singleSessionPrice = sspRaw ? parseInt(sspRaw, 10) : undefined;
    const englishPriceFrom = readEnglishPriceFrom(formData) ?? undefined;
    const { salesMemberId, salesChannel } = readSales(formData);

    if (!fullName) return { ok: false, error: await localizeError("氏名を入力してください") };

    const created = await addCustomer({
      fullName, email, dateOfBirth, address, phoneNumber, desiredStartDate,
      singleSessionPrice: me.isAdmin ? singleSessionPrice : undefined, englishPriceFrom,
      salesMemberId: salesMemberId ?? undefined, salesChannel,
      agreedToTerms: false, status: "trial", customerType: me.isAdmin ? customerType : "individual", note,
      lessonMinutes: readLessonMinutes(formData) ?? undefined,
      // 新規登録の画面にも請求設定があるので、ここで保存しないと黙って消える
      ...(me.isAdmin ? readBilling(formData) : {}),
    });
    await logActivity({ action: "create", entityType: "customer", entityId: created.id, summary: `顧客を追加: ${fullName}` });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e, "顧客の追加に失敗しました") };
  }
}

export async function updateCustomerAction(id: string, formData: FormData): Promise<CustomerActionResult> {
  try {
    // 管理者と受付の担当（サム・野口）。受付の担当が直しても、単価・請求・顧客区分は今の値のまま
    const me = await requireReception();
    const fullName         = (formData.get("fullName")         as string)?.trim();
    const email            = (formData.get("email")            as string)?.trim() || null;
    const dateOfBirth      = (formData.get("dateOfBirth")      as string)?.trim() || null;
    const address          = (formData.get("address")          as string)?.trim() || null;
    const phoneNumber      = (formData.get("phoneNumber")      as string)?.trim() || null;
    const desiredStartDate = (formData.get("desiredStartDate") as string)?.trim() || null;
    const customerType     = ((formData.get("customerType") as string)?.trim() || "individual") as CustomerType;
    const note             = (formData.get("note")             as string)?.trim() || null;
    const sspRaw           = (formData.get("singleSessionPrice") as string)?.trim();
    const singleSessionPrice = sspRaw ? parseInt(sspRaw, 10) : null;
    const { salesMemberId, salesChannel } = readSales(formData);
    if (!fullName) return { ok: false, error: await localizeError("氏名を入力してください") };

    const money = me.isAdmin
      ? { customerType, singleSessionPrice, ...readBilling(formData) }
      : await (async () => {
          const c = await getCustomer(id);
          if (!c) throw new Error("顧客が見つかりません");
          return {
            customerType: c.customerType, singleSessionPrice: c.singleSessionPrice ?? null,
            billingName: c.billingName ?? null, billingToCustomerId: c.billingToCustomerId ?? null,
            sessionTiers: c.sessionTiers ?? null, billingCutoffDay: c.billingCutoffDay ?? null,
            invoiceSendDay: c.invoiceSendDay ?? null, paymentDueMonth: c.paymentDueMonth,
            paymentDueDay: c.paymentDueDay ?? null, invoiceTaxExcluded: !!c.invoiceTaxExcluded,
            billingContactName: c.billingContactName ?? null,
          };
        })();
    await updateCustomer(id, {
      fullName, email, dateOfBirth, address, phoneNumber, desiredStartDate, note,
      salesMemberId, salesChannel,
      englishPriceFrom: readEnglishPriceFrom(formData),
      lessonMinutes: readLessonMinutes(formData),
      ...money,
    });
    await logActivity({ action: "update", entityType: "customer", entityId: id, summary: `顧客を編集: ${fullName}` });
    revalidatePath("/invoices");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e, "顧客の更新に失敗しました") };
  }
}

export async function updateCustomerStatusAction(id: string, status: CustomerStatus) {
  await requireReception();
  await updateCustomer(id, { status });
  await logActivity({ action: "update", entityType: "customer", entityId: id, summary: `顧客ステータスを変更: ${STATUS_LABEL[status]}` });
  revalidatePath("/master/customers");
}

export async function deleteCustomerAction(id: string) {
  await requireAdmin();
  await deleteCustomer(id);
  await logActivity({ action: "delete", entityType: "customer", entityId: id, summary: "顧客を削除" });
  revalidatePath("/master/customers");
}
