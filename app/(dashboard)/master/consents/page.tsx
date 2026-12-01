import { getConsentRecords } from "@/lib/consent-records";
import { getMembers, getCurrentIsAdmin } from "@/lib/members";
import { ConsentsClient } from "./consents-client";

export const dynamic = "force-dynamic";

/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export default async function ConsentsPage() {
  const [{ ready, records }, members, isAdmin] = await Promise.all([getConsentRecords(), getMembers(), getCurrentIsAdmin()]);
  return (
    <ConsentsClient
      ready={ready}
      records={records}
      trainers={members.map((m) => ({ id: m.id, name: m.name }))}
      isAdmin={isAdmin}
    />
  );
}
