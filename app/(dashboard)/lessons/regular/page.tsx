import { customersForStaff, lessonsForStaff, passesForStaff, venuesForStaff } from "@/lib/staff-view";
import { getLessons } from "@/lib/lessons";
import { getCustomers } from "@/lib/customers";
import { getCurrentMember, getMembersForViewer } from "@/lib/members";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getRentalGyms } from "@/lib/rental-gyms";
import { getStores } from "@/lib/stores";
import { getFctStores } from "@/lib/fct-stores";
import { getAvenirStores } from "@/lib/avenir-stores";
import { getCustomerVenueFees } from "@/lib/customer-venue-fees";
import { getTrialLessons } from "@/lib/trial-lessons";
import { RegularLessonsClient } from "./regular-lessons-client";
import { canAddSessionPass } from "@/lib/receipt-access";
import { PASS_UNPAID_FROM } from "@/lib/session-passes-types";
import { getPaidSourceIds } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function RegularLessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; customer?: string }>;
}) {
  const [{ q, customer: addFor }, lessons, customers, members, sessionPasses, customerPlans, rentalGyms, stores, fctStores, avenirStores, venueFees, trialLessons, member] = await Promise.all([
    searchParams,
    getLessons(),
    getCustomers(),
    getMembersForViewer(),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getRentalGyms(),
    getStores(),
    getFctStores(),
    getAvenirStores(),
    getCustomerVenueFees(),
    getTrialLessons(),
    getCurrentMember(),
  ]);
  // 回数券の未払い（2026-12-17 尚樹。スケジュールと同じ決まり：PASS_UNPAID_FROM より後に追加した券で、入金管理に入金の記録が無い）
  const candidates = sessionPasses.filter((p) => p.createdAt >= PASS_UNPAID_FROM).map((p) => p.id);
  const paid = await getPaidSourceIds("session_pass", candidates);
  const unpaidPassIds = candidates.filter((id) => !paid.has(id));
  const asStaff = !(member?.isAdmin);
  return (
    <RegularLessonsClient
      unpaidPassIds={unpaidPassIds}
      lessons={asStaff ? lessonsForStaff(lessons) : lessons}
      customers={asStaff ? customersForStaff(customers) : customers}
      members={members}
      sessionPasses={asStaff ? passesForStaff(sessionPasses) : sessionPasses}
      customerPlans={customerPlans}
      rentalGyms={asStaff ? venuesForStaff(rentalGyms) : rentalGyms}
      stores={asStaff ? venuesForStaff(stores) : stores}
      fctStores={asStaff ? venuesForStaff(fctStores) : fctStores}
      avenirStores={asStaff ? venuesForStaff(avenirStores) : avenirStores}
      venueFees={asStaff ? [] : venueFees}
      trialLessons={asStaff ? lessonsForStaff(trialLessons) : trialLessons}
      isAdmin={member?.isAdmin ?? false}
      canAddPass={canAddSessionPass(member)}
      currentMemberId={member?.id}
      initialSearch={q ?? (addFor ? customers.find((c) => c.id === addFor)?.fullName ?? "" : "")}
      initialAddCustomerId={addFor && customers.some((c) => c.id === addFor) ? addFor : undefined}
    />
  );
}
