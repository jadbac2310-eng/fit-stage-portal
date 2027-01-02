import { createAdminClient } from "./supabase";
import type { Member } from "./members";
import type { OrgContact } from "./org-contact-types";

/**
 * 組織図の連絡先（2027-01-02 野口さんの希望・尚樹の依頼）。
 * 呼んでよいのは、管理者と受付の担当（canReception）が見るときだけ。住所・口座・生年月日は読まない。
 */
export async function getOrgContacts(members: Pick<Member, "id" | "email">[]): Promise<Record<string, OrgContact>> {
  const db = createAdminClient();
  const ids = members.map((m) => m.id);
  const [phones, work] = await Promise.all([
    db.from("member_private").select("member_id, phone").in("member_id", ids),
    db.from("member_work_info").select("member_id, areas, hours, note, line_contact").in("member_id", ids),
  ]);
  if (phones.error) console.error("[org-contact] 電話を読めませんでした", phones.error.message);
  if (work.error) console.error("[org-contact] LINE を読めませんでした", work.error.message);
  const phoneOf = new Map((phones.data ?? []).map((r) => [r.member_id as string, r.phone as string | null]));
  const workOf = new Map((work.data ?? []).map((r) => [r.member_id as string, r]));
  return Object.fromEntries(members.map((m) => {
    const w = workOf.get(m.id);
    return [m.id, {
      line: w?.line_contact ?? undefined, phone: phoneOf.get(m.id) ?? undefined, email: m.email || undefined,
      areas: w?.areas ?? undefined, hours: w?.hours ?? undefined, note: w?.note ?? undefined,
    }];
  }));
}

/** LINE と電話だけを保存する（ほかの欄＝住所・口座・エリアには触らない） */
export async function saveOrgContact(memberId: string, c: { line?: string; phone?: string }, updatedBy: string): Promise<{ error?: string }> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const a = await db.from("member_work_info").upsert({ member_id: memberId, line_contact: c.line ?? null, updated_at: now, updated_by: updatedBy });
  if (a.error) return { error: a.error.message };
  const b = await db.from("member_private").upsert({ member_id: memberId, phone: c.phone ?? null, updated_at: now });
  return b.error ? { error: b.error.message } : {};
}
