import { getConsentRecords } from "@/lib/consent-records";
import { getMembers, getCurrentMember } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { getStores } from "@/lib/stores";
import { ConsentsClient } from "./consents-client";

export const dynamic = "force-dynamic";

/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export default async function ConsentsPage() {
  const [{ ready, records }, members, me, stores] = await Promise.all([getConsentRecords(), getMembers(), getCurrentMember(), getStores().catch(() => [])]);
  return (
    <ConsentsClient
      ready={ready}
      records={records}
      trainers={members.map((m) => ({ id: m.id, name: m.name }))}
      isAdmin={canReception(me)}
      stores={stores.map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}
