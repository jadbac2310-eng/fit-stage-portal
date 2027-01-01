"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember, getMembers } from "@/lib/members";
import { runAction, ActionError, localizeError, type ActionResult } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";
import { getMemberContract, saveMemberContract } from "@/lib/member-contracts";
import {
  type MemberContract, isContractStatus, nextContractStatus,
  APPENDIX_TYPES, NATIONALITIES, WORK_RESTRICTIONS, jstToday,
} from "@/lib/member-contracts-types";
import { isContractFileKind, memberCanSeeContractFiles, CONTRACT_FILE_MAX_BYTES } from "@/lib/member-contract-files-types";
import {
  saveContractFile, getContractFile, setContractFileKind, deleteContractFile, contractFileUrl,
} from "@/lib/member-contract-files";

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

// ── 契約書の PDF（2026-12-26 尚樹「契約書もさ、ポータルに保存できない？」） ──
// 入れる・消すのは代表だけ。開けるのは代表（全員分）と、契約が「締結済み」の本人（自分の分だけ。2027-01-01）。

/** 署名ずみの PDF が入ったら、契約の状態を「締結済み」にする（締結日が空なら今日） */
async function markSigned(memberId: string, byId: string): Promise<void> {
  const prev = await getMemberContract(memberId);
  if (prev?.status === "signed" && prev.signedOn) return;
  await saveMemberContract({ ...(prev ?? { memberId, status: "preparing" }), memberId, status: "signed", signedOn: prev?.signedOn ?? jstToday() }, byId);
}

export async function uploadContractFileAction(form: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    const memberId = String(form.get("memberId") ?? "");
    const kind = String(form.get("kind") ?? "draft");
    const file = form.get("file");
    if (!memberId) throw new ActionError("だれの契約書かを選んでください");
    if (!isContractFileKind(kind)) throw new ActionError("署名前か署名ずみかを選んでください");
    if (!(file instanceof File) || file.size === 0) throw new ActionError("PDF を選んでください");
    if (file.size > CONTRACT_FILE_MAX_BYTES) throw new ActionError("PDF が大きすぎます（20MBまで）");
    const bytes = await file.arrayBuffer();
    // 中身が PDF かを先頭の印で確かめる（名前だけ .pdf の別のファイルを入れない）
    const head = new TextDecoder().decode(bytes.slice(0, 5));
    if (head !== "%PDF-") throw new ActionError("PDF のファイルを選んでください");
    const members = await getMembers();
    if (!members.some((m) => m.id === memberId)) throw new ActionError("見つかりません。画面を読み込み直してください");
    const r = await saveContractFile({ memberId, kind, fileName: file.name || "契約書.pdf", bytes, uploadedBy: me.id });
    if (r.tableMissing) throw new ActionError("保管場所がまだありません（SQL の反映待ち）");
    if (r.error) throw new ActionError("保存できませんでした");
    if (kind === "signed") await markSigned(memberId, me.id);
    await logActivity({ action: "member.contract_file", entityType: "member", entityId: memberId, summary: kind === "signed" ? "署名ずみの契約書を保存" : "契約書（署名前）を保存", memberId: me.id, memberName: me.name });
    revalidatePath("/master/contracts"); revalidatePath("/master/members");
  });
}

export async function updateContractFileAction(id: string, patch: { kind?: string }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    const f = await getContractFile(id);
    if (!f) throw new ActionError("見つかりません。画面を読み込み直してください");
    if (patch.kind !== undefined) {
      if (!isContractFileKind(patch.kind)) throw new ActionError("署名前か署名ずみかを選んでください");
      const r = await setContractFileKind(id, patch.kind);
      if (r.error) throw new ActionError("保存できませんでした");
      if (patch.kind === "signed") await markSigned(f.memberId, me.id);
    }
    await logActivity({ action: "member.contract_file", entityType: "member", entityId: f.memberId, summary: "契約書の PDF の設定を変更", memberId: me.id, memberName: me.name });
    revalidatePath("/master/contracts"); revalidatePath("/master/members");
  });
}

export async function deleteContractFileAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireOwner();
    const f = await getContractFile(id);
    if (!f) return;
    const r = await deleteContractFile(id);
    if (r.error) throw new ActionError("消せませんでした");
    await logActivity({ action: "member.contract_file", entityType: "member", entityId: f.memberId, summary: "契約書の PDF を削除", memberId: me.id, memberName: me.name });
    revalidatePath("/master/contracts"); revalidatePath("/master/members");
  });
}

/** 開くための URL（1分だけ使える）。代表は全員分、本人は、契約が「締結済み」なら自分の分だけ */
export async function openContractFileAction(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: await localizeError("ログインし直してください") };
  const f = await getContractFile(id);
  const allowed = !!f && (me.isOwner || (f.memberId === me.id && memberCanSeeContractFiles((await getMemberContract(me.id))?.status)));
  if (!allowed) return { ok: false, error: await localizeError("見つかりません。画面を読み込み直してください") };
  const r = await contractFileUrl(id);
  if (!r.url) return { ok: false, error: await localizeError("開けませんでした") };
  return { ok: true, url: r.url };
}
