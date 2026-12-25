"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/members";
import { runAction, ActionError, type ActionResult } from "@/lib/run-action";
import { createAdminClient } from "@/lib/supabase";
import { logActivity } from "@/lib/activity-logs";

/**
 * お客様ごとの「獲得者」「調整担当」（2027年1月からの報酬）。決められるのは代表（オーナー）だけ（2026-12-21 尚樹）。
 */

async function requireOwner(): Promise<{ id: string; name: string }> {
  const me = await getCurrentMember();
  if (!me) throw new ActionError("ログインし直してください");
  if (!me.isOwner) throw new ActionError("獲得者・お客さま担当を決められるのは代表だけです");
  return { id: me.id, name: me.name };
}

function tableMissing(e: { message?: string; code?: string } | null): boolean {
  return !!e && (e.code === "42P01" || e.code === "42703" || /does not exist|schema cache/i.test(e.message ?? ""));
}

/** 獲得者を決める（空なら外す） */
export async function setAcquirerAction(customerId: string, memberId: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    const sb = createAdminClient();
    const { error } = await sb.from("customers").update({ acquirer_member_id: memberId || null }).eq("id", customerId);
    if (tableMissing(error)) throw new ActionError("表がまだありません（SQL の反映待ち）");
    if (error) throw new ActionError("保存できませんでした");
    await logActivity({ action: "customer.acquirer", entityType: "customer", entityId: customerId, summary: memberId ? "獲得者を設定" : "獲得者を外した", memberId: me.id, memberName: me.name });
    revalidatePath(`/master/customers/${customerId}`); revalidatePath("/commissions");
  });
}

/** 調整担当を「この月から この人」にする（空なら、その月から調整担当なし）。同じ月の行があれば置きかえる */
export async function setCoordinatorAction(customerId: string, memberId: string | null, startMonth: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth)) throw new ActionError("始める月を選んでください");
    const sb = createAdminClient();
    const { error } = await sb.from("customer_coordinators").upsert(
      { customer_id: customerId, member_id: memberId || null, start_month: `${startMonth}-01`, created_by: me.id },
      { onConflict: "customer_id,start_month" },
    );
    if (tableMissing(error)) throw new ActionError("表がまだありません（SQL の反映待ち）");
    if (error) throw new ActionError("保存できませんでした");
    await logActivity({ action: "customer.coordinator", entityType: "customer", entityId: customerId, summary: `お客さま担当を ${startMonth} から${memberId ? "設定" : "なし"}`, memberId: me.id, memberName: me.name });
    revalidatePath(`/master/customers/${customerId}`); revalidatePath("/commissions");
  });
}

/** 調整担当の履歴の1行を消す（まちがえて入れたとき） */
export async function deleteCoordinatorAction(customerId: string, rowId: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    const sb = createAdminClient();
    const { error } = await sb.from("customer_coordinators").delete().eq("id", rowId).eq("customer_id", customerId);
    if (error) throw new ActionError("保存できませんでした");
    await logActivity({ action: "customer.coordinator", entityType: "customer", entityId: customerId, summary: "お客さま担当の履歴を1行消した", memberId: me.id, memberName: me.name });
    revalidatePath(`/master/customers/${customerId}`); revalidatePath("/commissions");
  });
}
