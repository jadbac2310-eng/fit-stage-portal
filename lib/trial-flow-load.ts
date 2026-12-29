import { createAdminClient } from "./supabase";
import { getTrialLessonsInRange } from "./trial-lessons";
import { getConsentRecords } from "./consent-records";
import { getTrialConfirmMailSent, getTrialConfirmations, isTrialConfirmed } from "./activity-logs";
import { buildFlowDone, buildFlowMonths, buildTrialFlowRows, flowSince, isFlowTarget, type TrialFlowDone, type TrialFlowMonth, type TrialFlowRow } from "./trial-flow";

export interface TrialFlowData { rows: TrialFlowRow[]; months: TrialFlowMonth[]; done: TrialFlowDone[] }

/**
 * 体験までの流れ（新規のお客さまの画面の上に出す）。
 * 14日前が入っている月の1日〜半年先の体験だけ読む（月ごとの数を月まるごとで出すため）。
 */
export async function loadTrialFlow(now: number = Date.now()): Promise<TrialFlowData> {
  const since = flowSince(now);
  const to = new Date(now + 183 * 86400_000).toISOString();
  const all = await getTrialLessonsInRange(new Date(since).toISOString(), to);
  const months = buildFlowMonths(all, now);
  const done = buildFlowDone(all);
  const trials = all.filter((t) => isFlowTarget(t, now, since));
  if (trials.length === 0) return { rows: [], months, done };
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
  const rows = buildTrialFlowRows(trials, {
    now, since, customers, mailSent, confirmed,
    consents: consents.records.map((r) => ({ customerId: r.customerId, fullName: r.fullName, counseling: r.counseling })),
  });
  return { rows, months, done };
}
