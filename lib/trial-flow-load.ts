import { createAdminClient } from "./supabase";
import { getTrialLessonsInRange } from "./trial-lessons";
import { getConsentRecords } from "./consent-records";
import { getTrialConfirmMailSent, getTrialConfirmations, isTrialConfirmed } from "./activity-logs";
import { buildTrialFlowRows, isFlowTarget, type TrialFlowRow } from "./trial-flow";

/** 体験までの流れ（新規のお客さまの画面の上に出す）。14日前〜半年先の体験だけ読む */
export async function loadTrialFlow(now: number = Date.now()): Promise<TrialFlowRow[]> {
  const from = new Date(now - 14 * 86400_000).toISOString();
  const to = new Date(now + 183 * 86400_000).toISOString();
  const trials = (await getTrialLessonsInRange(from, to)).filter((t) => isFlowTarget(t, now));
  if (trials.length === 0) return [];
  const ids = [...new Set(trials.map((t) => t.customerId))];
  const [custRes, consents, mailSent, confirmations] = await Promise.all([
    createAdminClient().from("customers").select("id, email, english_price_from").in("id", ids.slice(0, 500)),
    getConsentRecords(),
    getTrialConfirmMailSent(),
    getTrialConfirmations(),
  ]);
  const customers: Record<string, { email?: string | null; english?: boolean }> = {};
  for (const c of (custRes.data ?? []) as { id: string; email: string | null; english_price_from: string | null }[]) {
    customers[c.id] = { email: c.email, english: !!c.english_price_from };
  }
  const confirmed: Record<string, "now" | "stale"> = {};
  for (const t of trials) {
    const c = confirmations[t.id];
    if (c) confirmed[t.id] = isTrialConfirmed(c, t.scheduledAt) ? "now" : "stale";
  }
  return buildTrialFlowRows(trials, {
    now, customers, mailSent, confirmed,
    consents: consents.records.map((r) => ({ customerId: r.customerId, fullName: r.fullName, counseling: r.counseling })),
  });
}
