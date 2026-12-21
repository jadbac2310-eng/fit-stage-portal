import { getCustomers } from "./customers";
import { getRoleContext } from "./commission-roles-data";
import { tieredLessonPricesAll } from "./session-tiers";
import { getLessons } from "./lessons";
import { getTrialLessons } from "./trial-lessons";
import { getHourlyTasks } from "./hourly-tasks";
import { getMembers } from "./members";
import { getAllSessionPasses } from "./session-passes";
import { getAllCustomerPlans } from "./customer-plans";
import { getAllPlans, buildLessonFeeMap, getAllSessionPassPrices, buildSessionPassPriceMap } from "./plans-master";
import { getMemberCustomerRates } from "./commission-rates";
import { getFctStores } from "./fct-stores";
import { getCommissionAdjustments } from "./commission-adjustments";
import { isBillableLessonStatus } from "./lessons-types";
import { type CommissionContext, toCommissionMembers } from "./commissions";
import { buildTrainerStatements } from "./commission-statement";
import { monthReadStart } from "./recent-months";

/**
 * その月のコミッション明細（全員ぶん）を、読むところから作る。
 *
 * コミッション明細の画面・代表のダッシュボードの「支払いが済んだか」の箱・朝のLINEの知らせ の3か所が、
 * 同じこの関数を呼ぶ（金額が画面ごとに食い違わないように。2026-11-10 に明細の画面から切り出した）。
 */
export async function loadTrainerStatements(month: string) {
  const { byMonth, members, hourlyTasks } = await loadTrainerStatementsForMonths([month]);
  return { statements: byMonth[month] ?? [], members, hourlyTasks };
}

/**
 * いくつかの月の明細を、1回の読み込みでまとめて作る（代表の箱で、前の月のやり残しも見るため。2026-12-01）。
 * 1か月ずつ呼ぶと、顧客・回数券などを月の数だけ読み直すことになる。
 * 計算は月ごとに buildTrainerStatements を呼ぶだけなので、1か月ずつ作ったときと同じ金額になる。
 */
export async function loadTrainerStatementsForMonths(months: string[]) {
  // いちばん古い月（と締日ずれのための前月）から読む
  const since = monthReadStart([...months].sort()[0] ?? "");
  const [customers, lessons, trialLessons, hourlyTasks, sessionPasses, customerPlans, members, plansMaster, sessionPassPrices, allRates, fctStores, adjustments] = await Promise.all([
    getCustomers(),
    getLessons(since),
    getTrialLessons(since),
    getHourlyTasks(since),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getMembers(),
    getAllPlans(),
    getAllSessionPassPrices(),
    getMemberCustomerRates(),
    getFctStores(),
    getCommissionAdjustments(),
  ]);

  const ctx: CommissionContext = {
    // 2027年1月からの報酬（獲得者・調整担当・割合）
    roles: await getRoleContext(),
    customers, sessionPasses, customerPlans,
    members: toCommissionMembers(members),
    trainerRates: allRates.map((r) => ({ memberId: r.memberId, customerId: r.customerId, rate: r.rate, fixedAmount: r.fixedAmount })),
    lessonFees: buildLessonFeeMap(plansMaster),
    // 段階単価（請求書と同じ単価で歩合を出す）
    tieredPrices: tieredLessonPricesAll({ customers, lessons }),
    sessionPassPriceMap: buildSessionPassPriceMap(sessionPassPrices),
    fctStores: fctStores.map((f) => ({ id: f.id, rate: f.rate })),
  };

  const completedLessons = lessons.filter((l) => isBillableLessonStatus(l.status));
  const completedTrialLessons = trialLessons.filter((l) => l.status === "completed");
  const contractedTrialLessons = trialLessons.filter((l) => l.contracted === true);

  const byMonth: Record<string, ReturnType<typeof buildTrainerStatements>> = {};
  for (const month of months) {
    byMonth[month] = buildTrainerStatements(completedLessons, completedTrialLessons, contractedTrialLessons, hourlyTasks, month, ctx, adjustments);
  }
  return { byMonth, members, hourlyTasks };
}
