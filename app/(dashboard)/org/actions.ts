"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember, getMember } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { normalizePhone } from "@/lib/member-private";
import { saveOrgContact } from "@/lib/org-contact";
import { dialNumber, normalizeLineContact } from "@/lib/org-contact-types";
import { localizeError } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";

/** 組織図から、トレーナーの LINE と電話を直す。直せるのは管理者と受付の担当（サム・野口）だけ */
export async function saveOrgContactAction(id: string, formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const [target, me] = await Promise.all([getMember(id), getCurrentMember()]);
  if (!me || !canReception(me)) return { ok: false, error: await localizeError("連絡先を直す権限がありません") };
  if (!target) return { ok: false, error: await localizeError("担当者が見つかりません") };
  const rawLine = ((formData.get("line") as string | null) ?? "").trim();
  const phone = normalizePhone((formData.get("phone") as string | null) ?? "").slice(0, 30);
  const line = normalizeLineContact(rawLine);
  if (rawLine && !line) return { ok: false, error: await localizeError("LINE は、ID（半角の英数字）か、LINE の友だち追加のリンクを入れてください") };
  if (phone && !dialNumber(phone)) return { ok: false, error: await localizeError("電話番号のけたが足りません") };
  const r = await saveOrgContact(id, { line, phone: phone || undefined }, me.id);
  if (r.error) return { ok: false, error: await localizeError("連絡先を保存できませんでした。時間をおいて、もう一度お試しください") };
  // 記録には番号・ID を書かない
  await logActivity({ action: "update", entityType: "member", entityId: id, summary: `連絡先を更新: ${target.name}`, memberId: me.id, memberName: me.name }).catch(() => {});
  revalidatePath("/org");
  return { ok: true };
}
