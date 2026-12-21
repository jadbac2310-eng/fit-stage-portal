"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/members";
import { runAction, ActionError, type ActionResult } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";
import { getMemberContract, saveMemberContract } from "@/lib/member-contracts";
import {
  type MemberContract, isContractStatus, nextContractStatus,
  APPENDIX_TYPES, NATIONALITIES, WORK_RESTRICTIONS,
} from "@/lib/member-contracts-types";

/** 契約管理を直せるのは代表（オーナー）だけ（2026-12-21 尚樹） */
async function requireOwner(): Promise<{ id: string; name: string }> {
  const me = await getCurrentMember();
  if (!me) throw new ActionError("ログインし直してください");
  if (!me.isOwner) throw new ActionError("契約管理を使えるのは代表だけです");
  return { id: me.id, name: me.name };
}

const isYmd = (v?: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
const oneOf = <T extends { value: string }>(list: readonly T[], v?: string) =>
  v && list.some((x) => x.value === v) ? (v as T["value"]) : undefined;

export async function saveContractAction(input: MemberContract): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    if (!input.memberId) throw new ActionError("見つかりません。画面を読み込み直してください");
    if (!isContractStatus(input.status)) throw new ActionError("契約の状態を選んでください");
    for (const d of [input.residenceExpiry, input.outsidePermissionExpiry, input.cardCheckedOn, input.gmoSentOn, input.signedOn]) {
      if (!isYmd(d)) throw new ActionError("日付の形が正しくありません");
    }
    const prev = await getMemberContract(input.memberId);
    const clean: MemberContract = {
      ...input,
      appendixType: oneOf(APPENDIX_TYPES, input.appendixType),
      nationality: oneOf(NATIONALITIES, input.nationality),
      workRestriction: oneOf(WORK_RESTRICTIONS, input.workRestriction),
    };
    // 日本国籍の人には在留の欄を残さない
    if (clean.nationality === "japanese") {
      Object.assign(clean, {
        residenceStatus: undefined, residenceExpiry: undefined, workRestriction: undefined,
        outsidePermission: undefined, outsidePermissionExpiry: undefined, cardCheckedOn: undefined,
      });
    }
    if (!clean.outsidePermission) clean.outsidePermissionExpiry = undefined;
    clean.status = nextContractStatus(prev, clean);
    const r = await saveMemberContract(clean, me.id);
    if (r.tableMissing) throw new ActionError("表がまだありません（SQL の反映待ち）");
    if (r.error) throw new ActionError("保存できませんでした");
    // 記録には中身（在留資格など）を残さない
    await logActivity({ action: "member.contract", entityType: "member", entityId: input.memberId, summary: "契約管理を更新", memberId: me.id, memberName: me.name });
    revalidatePath("/master/contracts"); revalidatePath("/master/members");
  });
}
