import { getCustomers } from "./customers";
import { getLessons } from "./lessons";
import { getTrialLessons } from "./trial-lessons";
import { getAllSessionPasses } from "./session-passes";
import { getAllCustomerPlans } from "./customer-plans";
import { getMembers } from "./members";
import { getAllPlans, buildLessonFeeMap } from "./plans-master";
import { getFctStores } from "./fct-stores";
import { tieredLessonPricesAll } from "./session-tiers";
import { toCommissionMembers, type CommissionContext } from "./commissions";
import { pastMonthStats, type PastMonthStats } from "./company-stats";

/**
 * 「今月のFIT STAGE」で「‹」を押して前の月へ戻ったときに読む（2026-12-01 尚樹「遡りたい時にローディングしてそこは時間かかってもいい。
 * 最初にこの画面開くのに時間がかかるようになるのはやめたい」）。
 * ダッシュボードを開いたときには呼ばない。売上の伸び（％）だけに使うので、歩合率は読まない。
 * レッスンは、去年の同じ月と比べるために13か月前の1日から読む。
 */
export async function loadPastMonthStats(month: string): Promise<PastMonthStats> {
  const [y, m] = month.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1 - 13, 1));
  const since = `${s.getUTCFullYear()}-${String(s.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const [customers, lessons, trialLessons, sessionPasses, customerPlans, members, plansMaster, fctStores] = await Promise.all([
    getCustomers(),
    getLessons(since),
    getTrialLessons(),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getMembers(),
    getAllPlans(),
    getFctStores(),
  ]);
  const ctx: CommissionContext = {
    customers, sessionPasses, customerPlans,
    members: toCommissionMembers(members),
    trainerRates: [],
    lessonFees: buildLessonFeeMap(plansMaster),
    fctStores: fctStores.map((f) => ({ id: f.id, rate: f.rate })),
    tieredPrices: tieredLessonPricesAll({ customers, lessons }),
  };
  return pastMonthStats(customers, lessons, trialLessons, ctx, month);
}
