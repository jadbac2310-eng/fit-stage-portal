"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember, getMembers, requireAdmin } from "@/lib/members";
import { canEditPipeline } from "@/lib/pipeline-access";
import { runAction, ActionError, type ActionResult } from "@/lib/run-action";
import { notifyMembersByLine, jstDateLabel, jstTimeStr } from "@/lib/line-notify";
import { isStatusOf, APPLICANT_MANUAL_SOURCES, LEAD_MANUAL_SOURCES, type PipelineKind } from "@/lib/pipeline-types";
import {
  syncPipeline, setPipelineStatus, setPipelineContacted, setPipelineInterview, setPipelineMemo, setPipelineHidden, syncInterviewEvent,
  addPipelineApplicant, PipelineNotFound, PipelineDuplicate, getPipelineBasics, markPipelineTrial, setPipelineOwner, touchPipelineOwner,
} from "@/lib/pipeline";
import { sourceLabel } from "@/lib/pipeline-types";
import { addCustomer } from "@/lib/customers";
import { addTrialLesson } from "@/lib/trial-lessons";
import { getStores } from "@/lib/stores";
import type { DeliveryMode } from "@/lib/lessons-types";
import { logActivity } from "@/lib/activity-logs";
import { notifyLessonAdded, notifyOwnerCustomerCreated } from "@/lib/lesson-notify";

/**
 * 応募者・新規のお客さま（/pipeline）の手で直す所。
 * 状況・連絡・面談の日時・メモ・手で足す … 管理者と、lib/pipeline-access.ts の人（サム・野口。2026-12-17 尚樹）。ほかのスタッフは見るだけ。
 * 「更新」（取り込み直し）… ログインしている担当者なら誰でも。
 * 一覧から外す・戻す … 管理者だけ。
 */

async function requireMember(): Promise<void> {
  if (!(await getCurrentMember())) throw new ActionError("ログインし直してください");
}

async function requireEditor(): Promise<{ id: string }> {
  const me = await getCurrentMember();
  if (!me) throw new ActionError("ログインし直してください");
  if (!canEditPipeline(me)) throw new ActionError("見るだけの権限です（直せるのは、サム・野口・管理者です）");
  return { id: me.id };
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
    const me = await requireEditor();
    if (status !== "auto" && !isStatusOf(kind, status)) throw new ActionError("状況の値が正しくありません");
    await guard(() => setPipelineStatus(id, status));
    if (status === "closed") await touchPipelineOwner(id, me.id);
  });
}

/** 担当を手で決める（memberId が "auto" なら自動に戻す） */
export async function setOwnerAction(id: string, memberId: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireEditor();
    if (memberId !== "auto") {
      const m = (await getMembers()).find((x) => x.id === memberId);
      if (!m) throw new ActionError("担当者が見つかりません");
    }
    await guard(() => setPipelineOwner(id, memberId === "auto" ? null : memberId));
  });
}

export async function setContactedAction(id: string, contacted: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireEditor();
    await guard(() => setPipelineContacted(id, contacted));
    if (contacted) await touchPipelineOwner(id, me.id);
  });
}

/** 面談の日時。空にすると、ポータルのスケジュールからの自動に戻る */
/**
 * 面談の日時を保存する。schedule が true なら、スケジュールにも予定を作る・直す（2026-12-18〜）。
 * 予定の持ち主は保存した人、参加者は選んだ人。新しく入った参加者には LINE で知らせる（スケジュールの予定と同じ）。
 * 日時を消すと、この画面で作った予定も消す。
 */
export async function setInterviewAction(id: string, local: string, schedule?: { participantIds: string[] }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await getCurrentMember();
    if (!me) throw new ActionError("ログインし直してください");
    if (!canEditPipeline(me)) throw new ActionError("見るだけの権限です（直せるのは、サム・野口・管理者です）");
    const v = (local ?? "").trim();
    const iso = v ? jstLocalToISO(v) : null;
    if (v && !iso) throw new ActionError("日時の形が正しくありません");
    await guard(async () => {
      await setPipelineInterview(id, iso);
      if (!iso || schedule) {
        // 予定の持ち主は保存した人。自分を外して選んだときは、選んだ最初の人の予定にする
        const picked = schedule?.participantIds ?? [];
        const ownerId = picked.length === 0 || picked.includes(me.id) ? me.id : picked[0];
        const r = await syncInterviewEvent(id, iso, { ownerId, participantIds: picked });
        if (iso && r.notifyIds.length > 0) {
          await notifyMembersByLine(
            r.notifyIds.filter((x) => x !== me.id),
            `🗓 予定に追加されました\nトレーナー応募の面談：${r.name}\n${jstDateLabel(iso)} ${jstTimeStr(iso)}〜\n登録: ${me.name}`,
          );
        }
      }
    });
    revalidatePath("/schedule");
  });
}

export async function setMemoAction(id: string, memo: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireEditor();
    await guard(() => setPipelineMemo(id, memo ?? ""));
    if ((memo ?? "").trim()) await touchPipelineOwner(id, me.id);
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

/**
 * 新規のお客さま1行から、顧客と体験レッスンを作る（2026-12-21 尚樹「ボタン足して」）。
 * 届いたお名前・電話・メールが最初から入る（画面で直せる。LINE の表示名のままにしない）。
 * 作り方は、同意の記録の「体験レッスンを登録」（master/consents/actions.ts）と同じ（addCustomer → addTrialLesson）。
 * 直せる人（管理者・サム・野口）だけ。登録したら、その行を「体験予約済み」にする。
 */
export async function createTrialFromLeadAction(
  id: string,
  input: { fullName: string; phone?: string; email?: string; scheduledAt: string; trainerMemberId?: string; people?: string; location?: string; mode?: string; english?: boolean },
): Promise<ActionResult> {
  return runAction(async () => {
    const me = await getCurrentMember();
    if (!me) throw new ActionError("ログインし直してください");
    if (!canEditPipeline(me)) throw new ActionError("見るだけの権限です（登録できるのは、サム・野口・管理者です）");

    const row = await getPipelineBasics(id);
    if (!row) throw new ActionError("見つかりません。画面を読み込み直してください");
    if (row.kind !== "lead") throw new ActionError("お客さまの行だけ登録できます");
    if (row.status === "trial" || row.status === "joined") throw new ActionError("この方は、もう体験予約済みか入会済みです（体験レッスンの画面で確かめてください）");

    const fullName = (input.fullName ?? "").trim().slice(0, 100);
    if (!fullName) throw new ActionError("お名前を入れてください");
    const iso = jstLocalToISO((input.scheduledAt ?? "").trim());
    if (!iso) throw new ActionError("日時を入れてください");

    const email = (input.email ?? "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ActionError("メールアドレスの形が正しくありません");
    const phone = (input.phone ?? "").trim().slice(0, 40);

    const people = input.people === "2名" ? "2名" : "1名";
    const modeRaw = (input.mode ?? "onsite").trim();
    let store: { id: string; name: string; fee: number } | null = null;
    if (modeRaw.startsWith("store:")) {
      const sid = modeRaw.slice("store:".length);
      store = (await getStores()).find((s) => s.id === sid) ?? null;
      if (!store) throw new ActionError("店舗が見つかりません。画面を読み込み直してください");
    }
    const deliveryMode: DeliveryMode = store ? "store" : modeRaw === "online" ? "online" : "onsite";
    const location = store ? store.name : (input.location ?? "").trim().slice(0, 200);

    // 英語のお客さま：英語の料金を使い始める日＝登録した日（日本時間）。CLAUDE.md「英語で受ける出張は別の料金」
    const todayJst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

    const customer = await addCustomer({
      email: email || undefined,
      fullName,
      phoneNumber: phone || undefined,
      status: "trial",
      customerType: "individual",
      agreedToTerms: false,
      ...(input.english ? { englishPriceFrom: todayJst } : {}),
    });

    const note = [
      `利用人数: ${people}`,
      !store && location ? `場所: ${location}` : null,
      `経路: 新規のお客さま（${sourceLabel(row.source, false)}）`,
    ].filter(Boolean).join("\n");

    const trial = await addTrialLesson({
      customerId: customer.id,
      scheduledAt: iso,
      trainerMemberId: (input.trainerMemberId ?? "").trim() || undefined,
      location: location || undefined,
      deliveryMode,
      storeId: store?.id ?? null,
      storeFee: store ? store.fee : null,
      note,
    });

    await markPipelineTrial(id, { email: email || undefined, phone: phone || undefined })
      .catch((e) => console.error("[pipeline] 体験予約済みにできません", e));
    await touchPipelineOwner(id, (await getCurrentMember())?.id);

    await logActivity({
      action: "create", entityType: "trial_lesson", entityId: trial.id,
      summary: `体験レッスンを追加（新規のお客さまから）: ${fullName}`,
    });
    await notifyOwnerCustomerCreated({ customerName: fullName, by: me, via: "新規のお客さまの「顧客と体験を登録」" });
    await notifyLessonAdded(me, "体験レッスン", [{
      customerName: trial.customerName, scheduledAt: trial.scheduledAt, course: trial.course,
      trainerName: trial.trainerMemberName, location: trial.location,
    }]).catch((e) => console.error("[pipeline] 体験の登録の知らせに失敗", e));

    revalidatePath("/leads");
    revalidatePath("/lessons/trial");
    revalidatePath("/customers");
  });
}
