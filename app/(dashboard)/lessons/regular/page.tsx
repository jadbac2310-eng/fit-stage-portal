import { getLessons } from "@/lib/lessons";
import { getCustomers } from "@/lib/customers";
import { getMembers, getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { ReceiptAccessProvider } from "@/components/receipt/receipt-access";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getRentalGyms } from "@/lib/rental-gyms";
import { getStores } from "@/lib/stores";
import { getFctStores } from "@/lib/fct-stores";
import { getAvenirStores } from "@/lib/avenir-stores";
import { getCustomerVenueFees } from "@/lib/customer-venue-fees";
import { getTrialLessons } from "@/lib/trial-lessons";
import { RegularLessonsClient } from "./regular-lessons-client";
import { PASS_UNPAID_FROM } from "@/lib/session-passes-types";
import { getPaidSourceIds } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function RegularLessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ q }, lessons, customers, members, sessionPasses, customerPlans, rentalGyms, stores, fctStores, avenirStores, venueFees, trialLessons, member] = await Promise.all([
    searchParams,
    getLessons(),
    getCustomers(),
    getMembers(),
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
  return (
    <ReceiptAccessProvider allowed={canIssueReceipt(member)}>
      <RegularLessonsClient
        unpaidPassIds={unpaidPassIds}
        lessons={lessons}
        customers={customers}
        members={members}
        sessionPasses={sessionPasses}
        customerPlans={customerPlans}
        rentalGyms={rentalGyms}
        stores={stores}
        fctStores={fctStores}
        avenirStores={avenirStores}
        venueFees={venueFees}
        trialLessons={trialLessons}
        isAdmin={member?.isAdmin ?? false}
        currentMemberId={member?.id}
        initialSearch={q ?? ""}
      />
    </ReceiptAccessProvider>
  );
}
