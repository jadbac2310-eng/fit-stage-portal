import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { getCustomers } from "@/lib/customers";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getLessons } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getAllPlans, getAllSessionPassPrices, planUnitPrice, buildSessionPassPriceMap, buildLessonFeeMap } from "@/lib/plans-master";
import { getPayments, buildReceivables } from "@/lib/payments";
import { billingGroups, billingName } from "@/lib/invoices";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { monthReadStart } from "@/lib/recent-months";
import { PaymentsClient } from "./payments-client";

export const dynamic = "force-dynamic";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  // 管理者のほか、領収書を作れる人（野口さん）も開ける。野口さんは見るのと領収書だけ（入金の記録は付けられない。2026-12-22）
  const me = await getCurrentMember();
  const isAdmin = !!me?.isAdmin;
  if (!canIssueReceipt(me)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }

  const { month: monthParam } = await searchParams;
  const month = monthParam || currentMonth();
  // 入金管理もその月だけ見るもの。締日ずれのための前月まで読めば足りる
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
  for (const { biller, members } of billingGroups(customers)) {
    for (const m of members) billerMap[m.id] = { id: biller.id, name: billingName(biller) };
  }

  return (
    <PaymentsClient
      receivables={receivables}
      month={month}
      billerMap={billerMap}
      canEdit={isAdmin}
    />
  );
}
