import { getCustomers } from "@/lib/customers";
import { getRoleContext } from "@/lib/commission-roles-data";
import { getLessons } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getCurrentIsAdmin, getMembers } from "@/lib/members";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getAllPlans, buildLessonFeeMap, getAllSessionPassPrices, buildSessionPassPriceMap } from "@/lib/plans-master";
import { getMemberCustomerRates } from "@/lib/commission-rates";
import { getRentalGyms } from "@/lib/rental-gyms";
import { getFctStores } from "@/lib/fct-stores";
import { getAvenirStores } from "@/lib/avenir-stores";
import { getStores } from "@/lib/stores";
import { getHourlyTasks } from "@/lib/hourly-tasks";
import { getExpenses } from "@/lib/expenses";
import { getPayments } from "@/lib/payments";
import { getSideJobs } from "@/lib/side-jobs";
import { isBillableLessonStatus } from "@/lib/lessons-types";
import { RevenueDashboardClient } from "./dashboard-client";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const isAdmin = await getCurrentIsAdmin();

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }

  const [
    customers, lessons, trialLessons, sessionPasses, customerPlans, members, plansMaster, sessionPassPrices, allRates, rentalGyms, fctStores, avenirStores, storesMaster,
    hourlyTasks, expenses, payments, sideJobs, roles] = await Promise.all([
    getCustomers(),
    getLessons(),
    getTrialLessons(),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getMembers(),
    getAllPlans(),
    getAllSessionPassPrices(),
    getMemberCustomerRates(),
    getRentalGyms(),
    getFctStores(),
    getAvenirStores(),
    getStores(),
    getHourlyTasks(),
    getExpenses(),
    getPayments(),
    getSideJobs(),
    getRoleContext(),
  ]);

  const completedLessons = lessons.filter((l) => isBillableLessonStatus(l.status));
  const contractedTrials = trialLessons.filter((l) => l.contracted === true);
  const completedTrialLessons = trialLessons.filter((l) => l.status === "completed");

  return (
    <RevenueDashboardClient
      roles={roles}
      customers={customers}
      lessons={completedLessons}
      trialLessons={contractedTrials}
      completedTrialLessons={completedTrialLessons}
      sessionPasses={sessionPasses}
      customerPlans={customerPlans}
      lessonFees={buildLessonFeeMap(plansMaster)}
      sessionPassPriceMap={buildSessionPassPriceMap(sessionPassPrices)}
      members={members.map((m) => ({ id: m.id, name: m.name, isOwner: m.isOwner, trainingPay: m.trainingPay, trainingFrom: m.trainingFrom, trainingUntil: m.trainingUntil, rate: m.newTermsRate }))}
      trainerRates={allRates.map((r) => ({ memberId: r.memberId, customerId: r.customerId, rate: r.rate, fixedAmount: r.fixedAmount }))}
      hourlyTasks={hourlyTasks}
      expenses={expenses}
      sideJobs={sideJobs}
      payments={payments.map((p) => ({ amount: p.amount, method: p.method, paidAt: p.paidAt }))}
      rentalGyms={rentalGyms.map((g) => ({ id: g.id, name: g.name }))}
      fctStores={fctStores.map((f) => ({ id: f.id, name: f.name, rate: f.rate }))}
      avenirStores={avenirStores.map((a) => ({ id: a.id, name: a.name }))}
      stores={storesMaster.map((v) => ({ id: v.id, name: v.name }))}
    />
  );
}
