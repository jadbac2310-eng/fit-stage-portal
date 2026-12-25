import { getCustomers } from "./customers";
import type { Customer } from "./customers-types";
import { getAllSessionPasses } from "./session-passes";
import { getAllCustomerPlans } from "./customer-plans";
import { getLessons } from "./lessons";
import { getTrialLessons } from "./trial-lessons";
import { getAllPlans, getAllSessionPassPrices, planUnitPrice, buildSessionPassPriceMap, buildLessonFeeMap } from "./plans-master";
import { getPayments, buildReceivables, type Receivable } from "./payments";
import { billingGroups, billingName } from "./invoices";
import { tieredLessonPricesAll } from "./session-tiers";
import { monthReadStart } from "./recent-months";

/**
 * 対象月の売上と入金（入金の画面・請求書の画面・まとめた領収書で同じものを使う。2026-12-25）。
 * billerMap：顧客ID → 請求のまとめ先（id・宛名）。billers：まとめ先の顧客。
 */
export async function loadMonthReceivables(month: string): Promise<{
  receivables: Receivable[];
  billerMap: Record<string, { id: string; name: string }>;
  billers: Map<string, Customer>;
}> {
  const since = monthReadStart(month);
  const [customers, passes, plans, lessons, trialLessons, plansMaster, sppPrices, payments] = await Promise.all([
    getCustomers(), getAllSessionPasses(), getAllCustomerPlans(), getLessons(since), getTrialLessons(since),
    getAllPlans(), getAllSessionPassPrices(), getPayments(),
  ]);

  const singleMaster = plansMaster.find((p) => p.paymentType === "single");
  const singleFee = singleMaster ? planUnitPrice(singleMaster) : 0;
  // 段階単価（まとめた人数の合計で単価が変わる契約）
  const tieredPrices = tieredLessonPricesAll({ customers, lessons });

  const receivables = buildReceivables(month, {
    customers, passes, plans, lessons, trialLessons, payments,
    singleSessionFee: singleFee,
    sessionPassPriceMap: buildSessionPassPriceMap(sppPrices),
    lessonFees: buildLessonFeeMap(plansMaster),
    tieredPrices,
  });

  // 同じ会社・人物への請求をまとめる先（billingToCustomerId）ごとに顧客IDをグルーピングする
  const billerMap: Record<string, { id: string; name: string }> = {};
  const billers = new Map<string, Customer>();
  for (const { biller, members } of billingGroups(customers)) {
    billers.set(biller.id, biller);
    for (const m of members) billerMap[m.id] = { id: biller.id, name: billingName(biller) };
  }
  return { receivables, billerMap, billers };
}

/** 請求のまとめ先ごとの入金のようす（請求書の画面の印） */
export type BillerPayState = "paid" | "partial" | "unpaid";

export function billerPayStates(
  receivables: Receivable[], billerMap: Record<string, { id: string; name: string }>,
): Record<string, BillerPayState> {
  const count: Record<string, { all: number; paid: number }> = {};
  for (const r of receivables) {
    const key = billerMap[r.customerId]?.id ?? r.customerId;
    const c = (count[key] ??= { all: 0, paid: 0 });
    c.all++;
    if (r.payment) c.paid++;
  }
  const out: Record<string, BillerPayState> = {};
  for (const [k, c] of Object.entries(count)) out[k] = c.paid === c.all ? "paid" : c.paid > 0 ? "partial" : "unpaid";
  return out;
}
