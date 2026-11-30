import { getConsentRecords } from "@/lib/consent-records";
import { ConsentsClient } from "./consents-client";

export const dynamic = "force-dynamic";

/** 確認事項への同意の記録（HPのフォームから届く。2026-11-30） */
export default async function ConsentsPage() {
  const { ready, records } = await getConsentRecords();
  return <ConsentsClient ready={ready} records={records} />;
}
