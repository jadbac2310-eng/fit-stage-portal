import { getConsentRecords } from "@/lib/consent-records";
import { getCurrentMember, getMembersForViewer } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { getStores } from "@/lib/stores";
import { getTrialLessonsInRange } from "@/lib/trial-lessons";
import { createAdminClient } from "@/lib/supabase";
import { ConsentsClient, type LinkableTrial } from "./consents-client";

export const dynamic = "force-dynamic";

/**
 * 同意の記録につなげる体験の候補（2026-12-22）。
 * 3日前〜30日先の、取り消していない体験のうち、まだ同意の記録とつながっていない顧客の分。
 * LINE で受けて表示名で先に登録した体験に、あとから本名で届いた同意をつなぐため。
 */
async function linkableTrials(linkedCustomerIds: Set<string>): Promise<LinkableTrial[]> {
  const now = Date.now();
  const trials = await getTrialLessonsInRange(
    new Date(now - 3 * 86400000).toISOString(),
    new Date(now + 30 * 86400000).toISOString(),
  ).catch(() => []);
  const open = trials.filter((t) => t.status !== "cancelled"
    && (!linkedCustomerIds.has(t.customerId) || (t.pairCustomerId && !linkedCustomerIds.has(t.pairCustomerId))));
  const pairIds = [...new Set(open.map((t) => t.pairCustomerId).filter((x): x is string => !!x))];
  const pairNames = new Map<string, string>();
  if (pairIds.length > 0) {
    const { data } = await createAdminClient().from("customers").select("id, full_name").in("id", pairIds);
    for (const r of (data ?? []) as { id: string; full_name: string }[]) pairNames.set(r.id, r.full_name);
  }
  return open.map((t) => ({
    id: t.id,
    scheduledAt: t.scheduledAt,
    customerName: t.customerName,
    mainLinked: linkedCustomerIds.has(t.customerId),
    pairName: t.pairCustomerId ? pairNames.get(t.pairCustomerId) ?? "2人目" : undefined,
    pairLinked: t.pairCustomerId ? linkedCustomerIds.has(t.pairCustomerId) : undefined,
    trainerName: t.trainerMemberName ?? "",
    location: t.location ?? "",
  }));
}

/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export default async function ConsentsPage() {
  const [{ ready, records }, members, me, stores] = await Promise.all([getConsentRecords(), getMembersForViewer(), getCurrentMember(), getStores().catch(() => [])]);
  const linked = new Set(records.map((r) => r.customerId).filter((x): x is string => !!x));
  const trials = ready ? await linkableTrials(linked) : [];
  return (
    <ConsentsClient
      ready={ready}
      records={records}
      trainers={members.map((m) => ({ id: m.id, name: m.name }))}
      isAdmin={canReception(me)}
      stores={stores.map((s) => ({ id: s.id, name: s.name }))}
      trials={trials}
    />
  );
}
