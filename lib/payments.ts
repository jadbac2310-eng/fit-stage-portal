import { cache } from "react";
import { createAdminClient, fetchAllRows } from "./supabase";
import { currentMemberId } from "./audit";
import type { Customer } from "./customers-types";
import { isFctCustomer } from "./customers-types";
import type { SessionPass } from "./session-passes-types";
import type { CustomerPlanRecord } from "./customer-plans-types";
import type { Lesson } from "./lessons-types";
import { courseToPaymentType, isBillableLessonStatus, resolveSingleLessonAmount, isFreeLesson } from "./lessons-types";
import type { TrialLesson } from "./trial-lessons-types";
import { trialCourseLabel } from "./trial-lessons-types";
import { resolveTrialFee } from "./commissions";
import { englishOnsiteSinglePrice, onlineSinglePrice } from "./commissions-types";
import { enrollmentFeeOf } from "./enrollment-fee";
import { billingPeriod } from "./invoices";
import { paymentKey, type Payment, type PaymentSourceType, type Receivable } from "./payments-types";
export type { Payment, PaymentSourceType, Receivable } from "./payments-types";

type DbRow = {
  id:          string;
  source_type: PaymentSourceType;
  source_id:   string;
  customer_id: string | null;
  amount:      number;
  paid_at:     string | null;
  method:      string | null;
  note:        string | null;
  created_by:  string | null;
  created_at:  string;
  updated_at:  string;
};

function fromDb(row: DbRow): Payment {
  return {
    id:          row.id,
    sourceType:  row.source_type,
    sourceId:    row.source_id,
    customerId:  row.customer_id ?? undefined,
    amount:      row.amount,
    paidAt:      row.paid_at ?? undefined,
    method:      row.method ?? undefined,
    note:        row.note ?? undefined,
    createdById: row.created_by ?? undefined,
    createdAt:   row.created_at,
    updatedAt:   row.updated_at,
  };
}

async function getPaymentsUncached(): Promise<Payment[]> {
  const client = createAdminClient();
  // 1000行ずつ全件読む。ページの境目でぶれないように id 順で読む
  const { data, error } = await fetchAllRows((from, to) =>
    client.from("payments").select("*").order("id", { ascending: true }).range(from, to));
  if (error) {
    if (error.code === "42P01" || /does not exist|could not find the table/i.test(error.message)) return [];
    throw error;
  }
  return (data as DbRow[]).map(fromDb);
}

/** 入金の記録を1件読む（領収書用。2026-12-22）。無ければ null */
export async function getPaymentById(id: string): Promise<Payment | null> {
  const { data, error } = await createAdminClient().from("payments").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? fromDb(data as DbRow) : null;
}

/**
 * 指定した売上項目のうち、入金の記録があるものの id を返す（スケジュールの「未払い」表示用。2026-11-22）。
 * 全件は読まず、渡した id だけを引く。読めなかったときは全部「入金済み」として返す
 * （表を作る前や通信の失敗で、払った人に「未払い」と出すほうが困るため）。
 */
export async function getPaidSourceIds(sourceType: PaymentSourceType, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from("payments").select("source_id")
    .eq("source_type", sourceType)
    .in("source_id", ids);
  if (error) return new Set(ids);
  return new Set((data as { source_id: string }[]).map((r) => r.source_id));
}

/** 売上1項目の入金を記録/更新する（source_type + source_id で upsert）。 */
export async function recordPayment(input: {
  sourceType: PaymentSourceType;
  sourceId:   string;
  customerId?: string;
  amount:     number;
  paidAt?:    string | null;
  method?:    string | null;
  note?:      string | null;
}): Promise<void> {
  const { error } = await createAdminClient()
    .from("payments")
    .upsert({
      source_type: input.sourceType,
      source_id:   input.sourceId,
      customer_id: input.customerId ?? null,
      amount:      Math.round(input.amount) || 0,
      paid_at:     input.paidAt ?? null,
      method:      input.method ?? null,
      note:        input.note ?? null,
      created_by:  (await currentMemberId()) ?? null,
      updated_at:  new Date().toISOString(),
    }, { onConflict: "source_type,source_id" });
  if (error) throw error;
}

/**
 * 複数の売上項目の入金を、1回の書き込みでまとめて記録する。
 *
 * 1件ずつ順に書くと、途中で失敗したとき「半分だけ入金済み」になり、
 * 件数が多い会社（京阪など十数件）ほど時間もかかる。1回で書けば、全部入るか全部入らないか。
 * 同じ項目が2回入っていると upsert が丸ごと失敗するので、先に1つにまとめる。
 */
export async function recordPayments(inputs: {
  sourceType: PaymentSourceType;
  sourceId:   string;
  customerId?: string;
  amount:     number;
  paidAt?:    string | null;
  method?:    string | null;
  note?:      string | null;
}[]): Promise<void> {
  if (inputs.length === 0) return;
  const createdBy = (await currentMemberId()) ?? null;
  const now = new Date().toISOString();
  const rows = new Map<string, Record<string, unknown>>();
  for (const i of inputs) {
    rows.set(paymentKey(i.sourceType, i.sourceId), {
      source_type: i.sourceType,
      source_id:   i.sourceId,
      customer_id: i.customerId ?? null,
      amount:      Math.round(i.amount) || 0,
      paid_at:     i.paidAt ?? null,
      method:      i.method ?? null,
      note:        i.note ?? null,
      created_by:  createdBy,
      updated_at:  now,
    });
  }
  const { error } = await createAdminClient()
    .from("payments")
    .upsert([...rows.values()], { onConflict: "source_type,source_id" });
  if (error) throw error;
}

/** 入金記録を取り消す（未入金に戻す）。 */
export async function deletePayment(sourceType: PaymentSourceType, sourceId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("payments")
    .delete()
    .eq("source_type", sourceType)
    .eq("source_id", sourceId);
  if (error) throw error;
}

/**
 * 対象月に計上される売上項目（回数券・月額プラン・都度払い・体験レッスン・入会金）を列挙し、入金記録を紐づける。
 * 計上月は invoices と同じ基準（回数券/プランは購入月、都度と体験は実施月。締日のあるお客さまは請求書と同じ期間）。
 *
 * 請求書に出る項目と、ここに出る項目は必ず同じにすること。
 * 片方にしか無いと「請求書には載っているのに入金済みにできない」項目ができてしまう。
 */
export function buildReceivables(
  month: string,
  data: {
    customers: Customer[];
    passes: SessionPass[];
    plans: CustomerPlanRecord[];
    lessons: Lesson[];
    trialLessons?: TrialLesson[];
    payments: Payment[];
    singleSessionFee?: number;
    sessionPassPriceMap?: Record<number, Record<number, number>>;
    /** コース名→1回単価。体験レッスンの料金区分を解決するのに使う */
    lessonFees?: Record<string, number>;
    /** 段階単価を当てはめた「レッスンID → 単価」（lib/session-tiers.ts） */
    tieredPrices?: Record<string, number>;
  },
): Receivable[] {
  const nameOf = new Map(data.customers.map((c) => [c.id, c.fullName]));
  // 締日のあるお客さま（請求のまとめ先の締日）は、請求書と同じ期間で数える（2026-12-25 尚樹「日付の範囲がおかしい」。
  // それまでは入金の画面だけ暦の月で数えていて、20日締めのお客さまの 21日〜末日の分が、請求書と別の月に出ていた）
  const byId = new Map(data.customers.map((c) => [c.id, c]));
  const periodCache = new Map<string, { from: string; to: string }>();
  const inBill = (iso: string | undefined, customerId: string): boolean => {
    if (!iso) return false;
    let p = periodCache.get(customerId);
    if (!p) {
      let biller = byId.get(customerId);
      const seen = new Set<string>([customerId]);
      while (biller?.billingToCustomerId && byId.has(biller.billingToCustomerId) && !seen.has(biller.billingToCustomerId)) {
        seen.add(biller.billingToCustomerId);
        biller = byId.get(biller.billingToCustomerId);
      }
      p = billingPeriod(month, biller?.billingCutoffDay);
      periodCache.set(customerId, p);
    }
    const d = iso.slice(0, 10);
    return d >= p.from && d <= p.to;
  };
  const singleSessionFee = data.singleSessionFee ?? 0;
  const payMap = new Map(data.payments.map((p) => [paymentKey(p.sourceType, p.sourceId), p]));
  const items: Receivable[] = [];

  // 回数券（購入月で計上）
  for (const pass of data.passes) {
    if (!inBill(pass.purchasedAt, pass.customerId)) continue;
    const amount = pass.price ?? data.sessionPassPriceMap?.[pass.personCount]?.[pass.totalCount] ?? 0;
    if (amount <= 0) continue;
    const persons = pass.personCount && pass.personCount > 1 ? `（${pass.personCount}名）` : "";
    items.push({
      sourceType: "session_pass", sourceId: pass.id, customerId: pass.customerId,
      customerName: nameOf.get(pass.customerId) ?? "",
      label: `回数券 ${pass.totalCount}回${persons}`, date: pass.purchasedAt.slice(0, 10), amount,
      payment: payMap.get(paymentKey("session_pass", pass.id)),
    });
  }

  // 月額プラン（購入月で計上）。0円は「0円と決めた」扱いだが、入金管理には出さない
  for (const p of data.plans) {
    const date = p.purchasedAt ?? p.startedAt;
    if (!inBill(date, p.customerId) || p.price == null || p.price <= 0) continue;
    items.push({
      sourceType: "customer_plan", sourceId: p.id, customerId: p.customerId,
      customerName: nameOf.get(p.customerId) ?? "",
      label: `${p.plan}プラン`, date: date.slice(0, 10), amount: p.price,
      payment: payMap.get(paymentKey("customer_plan", p.id)),
    });
  }

  // 単発払い（都度・オンラインパーソナル等。その月に完了したもの）
  for (const l of data.lessons) {
    if (courseToPaymentType(l.course) !== "single" || !isBillableLessonStatus(l.status)) continue;
    if (!inBill(l.scheduledAt, l.customerId)) continue;
    const cust = data.customers.find((c) => c.id === l.customerId);
    // FCT経由のお客さまはお客さまから直接もらわない（FCTからまとめて入る）ので、
    // 1回ごとの入金管理には出さない。月の合計は請求書画面の「FCT分」で見る。
    if (isFctCustomer(cust)) continue;
    // 無料の回はお客様からもらわない。「無料（トレーナーに支払う）」の金額欄はトレーナーへの支払額なので、入金に出さない
    if (isFreeLesson(l.course)) continue;
    // 請求書と同じ順で決める（この回だけの金額 → 段階単価 → 顧客の都度単価 → 既定）
    const amount = l.amount
      ?? data.tieredPrices?.[l.id]
      ?? resolveSingleLessonAmount(null, cust?.singleSessionPrice)
      ?? englishOnsiteSinglePrice(cust, l)
      ?? onlineSinglePrice(cust, l)
      ?? singleSessionFee;
    if (amount <= 0) continue; // 0円は請求も入金も発生しないので入金管理には出さない
    items.push({
      sourceType: "single_lesson", sourceId: l.id, customerId: l.customerId,
      customerName: l.customerName,
      label: l.course && l.course !== "都度" ? l.course : "都度レッスン", date: l.scheduledAt.slice(0, 10), amount,
      payment: payMap.get(paymentKey("single_lesson", l.id)),
    });
  }

  // 体験レッスン（その月に実施したもの）。請求書と同じ基準で計上する
  for (const t of data.trialLessons ?? []) {
    if (t.status !== "completed") continue;
    if (!inBill(t.scheduledAt, t.customerId)) continue;
    const cust = data.customers.find((c) => c.id === t.customerId);
    // FCT経由のお客さまはお客さまから直接もらわないので、入金管理には出さない
    if (isFctCustomer(cust)) continue;
    const amount = resolveTrialFee(t, { lessonFees: data.lessonFees ?? {}, customers: data.customers });
    if (amount <= 0) continue;   // 無料体験は請求も入金も発生しない
    items.push({
      sourceType: "trial_lesson", sourceId: t.id, customerId: t.customerId,
      customerName: t.customerName || nameOf.get(t.customerId) || "",
      label: trialCourseLabel(t.course), date: t.scheduledAt.slice(0, 10), amount,
      payment: payMap.get(paymentKey("trial_lesson", t.id)),
    });
  }

  // 入会金（店舗の体験で入会したお客様から 5,500円。2026-12-02 尚樹「入会金も別でちゃんと一覧作っといて」）。
  // 金額とかかる条件は売上と同じ enrollmentFeeOf（店舗・成約・11/3以降・FCT以外）。体験の日の月に出す。
  // 入金の記録は 体験の id を source_id にして source_type "enrollment_fee" で残す（体験料の記録とは別の行）。
  for (const t of data.trialLessons ?? []) {
    if (t.status === "cancelled" || !inBill(t.scheduledAt, t.customerId)) continue;
    const amount = enrollmentFeeOf(t, data.customers);
    if (amount <= 0) continue;
    const name = t.customerName || nameOf.get(t.customerId) || "";
    items.push({
      sourceType: "enrollment_fee", sourceId: t.id, customerId: t.customerId,
      customerName: name,
      label: `入会金（${name}様）`, date: t.scheduledAt.slice(0, 10), amount,
      payment: payMap.get(paymentKey("enrollment_fee", t.id)),
    });
  }

  // 未入金を上に、次に日付順
  items.sort((a, b) => {
    const ap = a.payment ? 1 : 0, bp = b.payment ? 1 : 0;
    if (ap !== bp) return ap - bp;
    return a.date.localeCompare(b.date);
  });
  return items;
}

/**
 * 同じリクエストの中では1回だけ読む（React の cache）。
 *
 * 1ページ表示するのに、レイアウト・ページ・サーバーアクションが
 * それぞれ同じ表を取りに行っていた。中身は同じなので、最初の1回を使い回す。
 * 次のリクエストでは必ず読み直すので、画面が古くなることはない。
 */
export const getPayments = cache(getPaymentsUncached);
