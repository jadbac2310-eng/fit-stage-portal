"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember, requireAdmin } from "@/lib/members";
import { canEditPipeline } from "@/lib/pipeline-access";
import { runAction, ActionError, type ActionResult } from "@/lib/run-action";
import { isStatusOf, APPLICANT_MANUAL_SOURCES, LEAD_MANUAL_SOURCES, type PipelineKind } from "@/lib/pipeline-types";
import {
  syncPipeline, setPipelineStatus, setPipelineContacted, setPipelineInterview, setPipelineMemo, setPipelineHidden,
  addPipelineApplicant, PipelineNotFound, PipelineDuplicate,
} from "@/lib/pipeline";

/**
 * 応募者・新規のお客さま（/pipeline）の手で直す所。
 * 状況・連絡・面談の日時・メモ・手で足す … 管理者と、lib/pipeline-access.ts の人（サム・野口。2026-12-17 尚樹）。ほかのスタッフは見るだけ。
 * 「更新」（取り込み直し）… ログインしている担当者なら誰でも。
 * 一覧から外す・戻す … 管理者だけ。
 */

async function requireMember(): Promise<void> {
  if (!(await getCurrentMember())) throw new ActionError("ログインし直してください");
}

async function requireEditor(): Promise<void> {
  const me = await getCurrentMember();
  if (!me) throw new ActionError("ログインし直してください");
  if (!canEditPipeline(me)) throw new ActionError("見るだけの権限です（直せるのは、サム・野口・管理者です）");
}

async function guard(body: () => Promise<void>): Promise<void> {
  try {
    await body();
  } catch (e) {
    if (e instanceof PipelineNotFound) throw new ActionError("見つかりません。画面を読み込み直してください");
    throw e;
  }
  revalidatePath("/recruits"); revalidatePath("/leads");
}

/** 画面の日時（日本時間の「2026-12-21T10:00」）を ISO にする */
function jstLocalToISO(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const d = new Date(`${value.slice(0, 16)}:00+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** 「更新」：Gmail・LINE・お問い合わせ・スケジュールから、いま取り込み直す */
export async function refreshPipelineAction(): Promise<ActionResult> {
  return runAction(async () => {
    await requireMember();
    const r = await syncPipeline({ force: true });
    if (r.tableMissing) throw new ActionError("表がまだありません（SQL の反映待ち）");
    revalidatePath("/recruits"); revalidatePath("/leads");
  });
}

export async function setStatusAction(id: string, kind: PipelineKind, status: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    if (status !== "auto" && !isStatusOf(kind, status)) throw new ActionError("状況の値が正しくありません");
    await guard(() => setPipelineStatus(id, status));
  });
}

export async function setContactedAction(id: string, contacted: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    await guard(() => setPipelineContacted(id, contacted));
  });
}

/** 面談の日時。空にすると、ポータルのスケジュールからの自動に戻る */
export async function setInterviewAction(id: string, local: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    const v = (local ?? "").trim();
    const iso = v ? jstLocalToISO(v) : null;
    if (v && !iso) throw new ActionError("日時の形が正しくありません");
    await guard(() => setPipelineInterview(id, iso));
  });
}

export async function setMemoAction(id: string, memo: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    await guard(() => setPipelineMemo(id, memo ?? ""));
  });
}

export async function setHiddenAction(id: string, hidden: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    await guard(() => setPipelineHidden(id, hidden));
  });
}

export async function addApplicantAction(input: {
  kind?: PipelineKind; name: string; email?: string; phone?: string; area?: string; source: string; detail?: string; firstAt?: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    const name = (input.name ?? "").trim().slice(0, 100);
    if (!name) throw new ActionError("名前を入れてください");
    const kind: PipelineKind = input.kind === "lead" ? "lead" : "applicant";
    const allowed: readonly string[] = kind === "lead" ? LEAD_MANUAL_SOURCES : APPLICANT_MANUAL_SOURCES;
    const source = allowed.includes(input.source) ? input.source : "manual";
    const emailIn = (input.email ?? "").trim();
    if (emailIn && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailIn)) throw new ActionError("メールアドレスの形が正しくありません");
    const firstAtIso = input.firstAt ? jstLocalToISO(`${input.firstAt.slice(0, 10)}T12:00`) ?? undefined : undefined;
    try {
      await addPipelineApplicant({
        kind, name, email: emailIn, phone: (input.phone ?? "").trim().slice(0, 40), area: (input.area ?? "").trim().slice(0, 200),
        source, detail: (input.detail ?? "").trim().slice(0, 300), firstAtIso,
      });
    } catch (e) {
      if (e instanceof PipelineDuplicate) {
        throw new ActionError(kind === "lead" ? "同じメールアドレスの人がもう一覧にいます" : "同じメールアドレスの応募者がもう一覧にいます");
      }
      throw e;
    }
    revalidatePath("/recruits"); revalidatePath("/leads");
  });
}
