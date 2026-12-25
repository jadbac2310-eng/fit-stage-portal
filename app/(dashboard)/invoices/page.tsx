import { getCustomers, isFctCustomer } from "@/lib/customers";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getLessons } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getCustomerMonthlyItems } from "@/lib/customer-monthly-items";
import { getFctStores } from "@/lib/fct-stores";
import { getAllPlans } from "@/lib/plans-master";
import { getCurrentMember } from "@/lib/members";
import { billingGroups, buildGroupInvoice, invoiceFeesFromPlans, fctLessonSummary } from "@/lib/invoices";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { courseToPaymentType, isBillableLessonStatus } from "@/lib/lessons-types";
import { monthReadStart } from "@/lib/recent-months";
import { getInvoiceMailRecords } from "@/lib/invoice-mail-guard";
import { getInvoiceDone } from "@/lib/invoice-done";
import { loadMonthReceivables, billerPayStates } from "@/lib/receivables-load";
import { InvoicesClient } from "./invoices-client";

export const dynamic = "force-dynamic";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const member = await getCurrentMember();
  if (!member?.isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 px-6 text-center">
        <p className="text-4xl">🧾</p>
        <p className="text-sm font-semibold text-gray-600">権限がありません</p>
        <p className="text-xs text-gray-400">請求書の発行は管理者のみ可能です</p>
      </div>
    );
  }

  const { month: monthParam } = await searchParams;
  const month = monthParam || currentMonth();
  // 請求書はその月だけ見るもの。締日ずれのための前月まで読めば足りる
  const since = monthReadStart(month);

  const [customers, plans, passes, lessons, trialLessons, plansMaster, monthlyItems, fctStores, mailRecords, doneState] = await Promise.all([
    getCustomers(),
    getAllCustomerPlans(),
    getAllSessionPasses(),
    getLessons(since),
    getTrialLessons(since),
    getAllPlans(),
    getCustomerMonthlyItems(),
    getFctStores(),
    getInvoiceMailRecords(month),
    getInvoiceDone(month),
  ]);
  // 請求先ごとの入金のようす（入金の画面と同じ数え方。領収書は入金の画面で作る。2026-12-25）
  const { receivables, billerMap } = await loadMonthReceivables(month);
  const payStates = billerPayStates(receivables, billerMap);

    // 段階単価（まとめた人数の合計で単価が変わる契約）をレッスンごとに当てはめる
  const tieredPrices = tieredLessonPricesAll({ customers, lessons });

const fees = invoiceFeesFromPlans(plansMaster);

  const invoices = billingGroups(customers)
    .map((g) => buildGroupInvoice(g.biller, g.members, month, { plans, passes, lessons, trialLessons, monthlyItems, tieredPrices }, fees))
    .filter((inv) => inv.lines.length > 0) // 明細があれば出す（合計0円でも隠さない）
    .sort((a, b) => a.customerName.localeCompare(b.customerName, "ja"));

  // 請求漏れの検知: 実施済み（完了・当日キャンセル）なのにコース未設定のレッスン。
  // コースが無いと請求書の明細にも回数券の消化にもならず、どこにも計上されない。
  // FCT経由のお客さまはそもそも請求書を出さないので、この警告の対象外
  const fctCustomerIds = new Set(customers.filter(isFctCustomer).map((c) => c.id));
  const uncounted = lessons
    .filter((l) =>
      l.scheduledAt.slice(0, 7) === month &&
      isBillableLessonStatus(l.status) &&
      !fctCustomerIds.has(l.customerId) &&
      !courseToPaymentType(l.course) &&
      !l.sessionPassId)
    .map((l) => ({
      id: l.id,
      date: l.scheduledAt.slice(0, 10),
      customerName: l.customerName || customers.find((c) => c.id === l.customerId)?.fullName || "（不明）",
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // FCT経由のお客さま。請求書は出さないので、月の件数と合計だけ別に出す
  const fct = fctLessonSummary(customers, month, lessons, fctStores);

  // 請求先ごとに、いちばん新しい「メールで送った記録」を1つ（新しい順に来るので最初の1件）
  const lastMail: Record<string, { at: string; to: string; pending: boolean }> = {};
  for (const r of mailRecords) if (!lastMail[r.billerId]) lastMail[r.billerId] = { at: r.at, to: r.to, pending: r.pending };

  return <InvoicesClient invoices={invoices} month={month} uncounted={uncounted} fct={fct} lastMail={lastMail} done={doneState.done} doneReady={doneState.ready} payStates={payStates} />;
}
