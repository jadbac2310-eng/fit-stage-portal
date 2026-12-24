import { createAdminClient } from "@/lib/supabase";
import { linkConsentRecordToCustomer } from "@/lib/consent-records";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { getCustomer, updateCustomer } from "@/lib/customers";
import { getTrialLessonsInRange, updateTrialLesson } from "@/lib/trial-lessons";
import type { TrialLesson } from "@/lib/trial-lessons";
import { pickAutoLinkTarget, type AutoLinkCandidate } from "@/lib/consent-autolink-match";

/** 日本時間で「11/30 16:20」（備考に残す用） */
function jstShort(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/**
 * 同意の記録（同意ボタン・カウンセリングシート）を、登録ずみの体験の顧客につなぐ（同意の記録の画面のボタンと、自動の両方が使う）。
 * - 同意の記録 → その顧客
 * - 顧客の電話・メール・生年月日が空なら、届いた内容を入れる（入っている値は書きかえない）
 * - rename のときだけ、顧客の名前を届いたお名前にする
 * - 体験の備考に、カウンセリングシートの中身（まだ無い行だけ）と「確認事項: 同意済み（…）」を足す
 * 返すのは、つないだ顧客の名前（直したあと）と、直す前の名前。
 */
export async function linkConsentToTrial(
  record: ConsentRecord,
  trial: TrialLesson,
  who: "main" | "pair",
  rename: boolean,
): Promise<{ customerId: string; before: string; after: string }> {
  const customerId = who === "pair" && trial.pairCustomerId ? trial.pairCustomerId : trial.customerId;
  const customer = await getCustomer(customerId);
  if (!customer) throw new Error("体験の顧客が見つかりません");

  const m = record.fullName.match(/^(.*?)（ご記入：(.+)）$/);
  const fullName = (m ? m[1] : record.fullName).trim();
  const signer = m ? m[2].trim() : "";

  const patch: Parameters<typeof updateCustomer>[1] = {};
  if (rename && fullName && fullName !== customer.fullName) patch.fullName = fullName;
  if (!customer.phoneNumber && record.phoneNumber) patch.phoneNumber = record.phoneNumber;
  if (!customer.email && record.email) patch.email = record.email;
  if (!customer.dateOfBirth && record.dateOfBirth) patch.dateOfBirth = record.dateOfBirth;
  if (Object.keys(patch).length > 0) await updateCustomer(customerId, patch);

  await linkConsentRecordToCustomer(record.id, customerId);

  const line = `確認事項: 同意済み（同意ボタン・${jstShort(record.agreedAt)}・${fullName}${signer ? `／ご記入：${signer}` : ""}）`;
  const note = (trial.note ?? "").trim();
  const have = new Set(note.split("\n").map((n) => n.trim()));
  const extra = [
    ...(record.counseling ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !have.has(l)),
    note.includes(line) ? null : line,
  ].filter(Boolean).join("\n");
  if (extra) {
    await updateTrialLesson(trial.id, { note: note ? `${note}\n${extra}` : extra })
      .catch((e) => console.error("[consents] 体験の備考に同意を書けません", e));
  }
  return { customerId, before: customer.fullName, after: patch.fullName ?? customer.fullName };
}

/**
 * 届いた記録を自動でつなげる体験を探す（2026-12-24）。
 * 3日前〜60日先の、取り消していない体験のうち、まだ同意とつながっていない人で、電話番号かメールが同じ人がちょうど1人のとき。
 */
export async function findAutoLinkTrial(record: ConsentRecord): Promise<{ trial: TrialLesson; who: "main" | "pair" } | null> {
  if (!record.phoneNumber && !record.email) return null;
  const now = Date.now();
  const trials = (await getTrialLessonsInRange(
    new Date(now - 3 * 86400000).toISOString(),
    new Date(now + 60 * 86400000).toISOString(),
  )).filter((t) => t.status !== "cancelled");
  if (trials.length === 0) return null;

  const ids = [...new Set(trials.flatMap((t) => [t.customerId, t.pairCustomerId].filter((x): x is string => !!x)))];
  const client = createAdminClient();
  const [{ data: cs }, { data: linked }] = await Promise.all([
    client.from("customers").select("id, phone_number, email").in("id", ids),
    client.from("consent_records").select("customer_id").in("customer_id", ids),
  ]);
  const info = new Map(((cs ?? []) as { id: string; phone_number: string | null; email: string | null }[]).map((c) => [c.id, c]));
  const done = new Set(((linked ?? []) as { customer_id: string | null }[]).map((r) => r.customer_id).filter(Boolean));

  const candidates: AutoLinkCandidate[] = [];
  for (const t of trials) {
    for (const [who, cid] of [["main", t.customerId], ["pair", t.pairCustomerId]] as const) {
      if (!cid || done.has(cid)) continue;
      const c = info.get(cid);
      candidates.push({ trialId: t.id, who, customerId: cid, phone: c?.phone_number, email: c?.email });
    }
  }
  const hit = pickAutoLinkTarget(record, candidates);
  if (!hit) return null;
  const trial = trials.find((t) => t.id === hit.trialId)!;
  return { trial, who: hit.who };
}
