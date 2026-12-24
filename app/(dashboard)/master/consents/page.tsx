import { getConsentRecords } from "@/lib/consent-records";
import { getCurrentMember, getMembersForViewer } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { getStores } from "@/lib/stores";
import { getTrialLessonsInRange } from "@/lib/trial-lessons";
import { createAdminClient } from "@/lib/supabase";
import { ConsentsClient, type LinkableTrial } from "./consents-client";
import { pickAutoLinkTarget, type AutoLinkCandidate } from "@/lib/consent-autolink-match";
import type { ConsentRecord } from "@/lib/consent-records-types";

export const dynamic = "force-dynamic";

/**
 * 同意の記録につなげる体験の候補（2026-12-22）。
 * 3日前〜30日先の、取り消していない体験のうち、まだ同意の記録とつながっていない顧客の分。
 * LINE で受けて表示名で先に登録した体験に、あとから本名で届いた同意をつなぐため。
 */
async function linkableTrials(linkedCustomerIds: Set<string>): Promise<{ list: LinkableTrial[]; candidates: AutoLinkCandidate[] }> {
  const now = Date.now();
  const trials = await getTrialLessonsInRange(
    new Date(now - 3 * 86400000).toISOString(),
    new Date(now + 30 * 86400000).toISOString(),
  ).catch(() => []);
  const open = trials.filter((t) => t.status !== "cancelled"
    && (!linkedCustomerIds.has(t.customerId) || (t.pairCustomerId && !linkedCustomerIds.has(t.pairCustomerId))));
  // 名前（2人目）と、電話番号・メール（当てはまりそうな体験を先に選んでおくため。2026-12-24）
  const ids = [...new Set(open.flatMap((t) => [t.customerId, t.pairCustomerId].filter((x): x is string => !!x)))];
  const info = new Map<string, { full_name: string; phone_number: string | null; email: string | null }>();
  if (ids.length > 0) {
    const { data } = await createAdminClient().from("customers").select("id, full_name, phone_number, email").in("id", ids);
    for (const r of (data ?? []) as { id: string; full_name: string; phone_number: string | null; email: string | null }[]) info.set(r.id, r);
  }
  const pairNames = new Map([...info].map(([id, r]) => [id, r.full_name]));
  const candidates: AutoLinkCandidate[] = open.flatMap((t) => [
    ...(!linkedCustomerIds.has(t.customerId) ? [{ trialId: t.id, who: "main" as const, customerId: t.customerId, phone: info.get(t.customerId)?.phone_number, email: info.get(t.customerId)?.email }] : []),
    ...(t.pairCustomerId && !linkedCustomerIds.has(t.pairCustomerId) ? [{ trialId: t.id, who: "pair" as const, customerId: t.pairCustomerId, phone: info.get(t.pairCustomerId)?.phone_number, email: info.get(t.pairCustomerId)?.email }] : []),
  ]);
  const list = open.map((t) => ({
    id: t.id,
    scheduledAt: t.scheduledAt,
    customerName: t.customerName,
    mainLinked: linkedCustomerIds.has(t.customerId),
    pairName: t.pairCustomerId ? pairNames.get(t.pairCustomerId) ?? "2人目" : undefined,
    pairLinked: t.pairCustomerId ? linkedCustomerIds.has(t.pairCustomerId) : undefined,
    trainerName: t.trainerMemberName ?? "",
    location: t.location ?? "",
  }));
  return { list, candidates };
}

/** 同意ボタンの記録ごとに、当てはまりそうな体験（電話番号かメールが同じ人がちょうど1人）を「<体験のid>|main」の形で */
function suggestions(records: ConsentRecord[], candidates: AutoLinkCandidate[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of records) {
    if (r.customerId || !r.form.includes("同意ボタン")) continue;
    const hit = pickAutoLinkTarget(r, candidates);
    if (hit) out[r.id] = `${hit.trialId}|${hit.who}`;
  }
  return out;
}

/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export default async function ConsentsPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r: focus } = await searchParams;
  const [{ ready, records }, members, me, stores] = await Promise.all([getConsentRecords(), getMembersForViewer(), getCurrentMember(), getStores().catch(() => [])]);
  const linked = new Set(records.map((r) => r.customerId).filter((x): x is string => !!x));
  const { list: trials, candidates } = ready ? await linkableTrials(linked) : { list: [], candidates: [] };
  return (
    <ConsentsClient
      ready={ready}
      records={records}
      trainers={members.map((m) => ({ id: m.id, name: m.name }))}
      isAdmin={canReception(me)}
      stores={stores.map((s) => ({ id: s.id, name: s.name }))}
      trials={trials}
      suggest={suggestions(records, candidates)}
      meId={me?.id ?? ""}
      // LINE の知らせのリンク（?r=記録のid）から開いたときは、その1件だけを出す
      focusId={focus && records.some((x) => x.id === focus) ? focus : ""}
    />
  );
}
