"use server";

import { revalidatePath } from "next/cache";
import {
  addCustomerPlan, updateCustomerPlan, deleteCustomerPlan,
  getCustomerPlans,
} from "@/lib/customer-plans";
import { plansOverlap } from "@/lib/customer-plans-types";
import { requireAdmin, getCurrentMember } from "@/lib/members";
import { PASS_MENUS } from "@/lib/session-pass-menus";
import { canAddSessionPass } from "@/lib/receipt-access";
import { addSessionPass, updateSessionPass, deleteSessionPass, getPassUsageRows } from "@/lib/session-passes";
import type { PassUsageRow } from "@/lib/session-passes-types";
import { attachPendingLessonsToPass } from "@/lib/pass-pending";
import type { ContractPlan } from "@/lib/customer-plans-types";
import { runAction, ActionError, localizeError, type ActionResult } from "@/lib/run-action";

async function checkOverlap(
  customerId: string,
  startedAt: string,
  endedAt: string | null,
  excludeId?: string,
): Promise<string | null> {
  const existing = await getCustomerPlans(customerId);
  const conflict = existing.find((p) => {
    if (p.id === excludeId) return false;
    return plansOverlap(startedAt, endedAt, p.startedAt, p.endedAt ?? null);
  });
  if (!conflict) return null;
  const label = conflict.endedAt
    ? `${conflict.startedAt} ～ ${conflict.endedAt}`
    : `${conflict.startedAt} ～ 現在`;
  return `期間が重複しています（既存プラン: ${label}）`;
}

export async function createPlanAction(formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    const customerId = (formData.get("customerId") as string)?.trim();
    const plan       = (formData.get("plan")       as string)?.trim() as ContractPlan;
    const startedAt   = (formData.get("startedAt")   as string)?.trim();
    const endedAt     = (formData.get("endedAt")     as string)?.trim() || null;
    const purchasedAt = (formData.get("purchasedAt") as string)?.trim() || undefined;
    const note        = (formData.get("note")        as string)?.trim() || undefined;
    const priceRaw    = (formData.get("price")       as string)?.trim();
    const price       = priceRaw ? parseInt(priceRaw, 10) : undefined;

    if (!customerId || !plan || !startedAt) return;

    const err = await checkOverlap(customerId, startedAt, endedAt);
    if (err) throw new ActionError(err);

    await addCustomerPlan({ customerId, plan, price, purchasedAt, startedAt, endedAt: endedAt ?? undefined, note });
    revalidatePath("/plans");
  });
}

export async function updatePlanAction(id: string, customerId: string, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    const plan      = (formData.get("plan")      as string)?.trim() as ContractPlan;
    const startedAt   = (formData.get("startedAt")   as string)?.trim();
    const endedAt     = (formData.get("endedAt")     as string)?.trim() || null;
    const purchasedAt = (formData.get("purchasedAt") as string)?.trim() || null;
    const note        = (formData.get("note")        as string)?.trim() || null;
    const priceRaw    = (formData.get("price")       as string)?.trim();
    const price       = priceRaw ? parseInt(priceRaw, 10) : null;

    if (!plan || !startedAt) return;

    const err = await checkOverlap(customerId, startedAt, endedAt, id);
    if (err) throw new ActionError(err);

    await updateCustomerPlan(id, { plan, price, purchasedAt: purchasedAt ?? startedAt, startedAt, endedAt, note });
    revalidatePath("/plans");
  });
}

export async function deletePlanAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    await deleteCustomerPlan(id);
    revalidatePath("/plans");
  });
}

// ─── 回数券 ───────────────────────────────────────────
/**
 * 回数券を追加する。うまくいったら、できた回数券の id も返す
 * （レッスンの登録フォームからその場で足したとき、足した券をそのまま選べるように）。
 */
export async function createSessionPassAction(formData: FormData): Promise<ActionResult & { passId?: string; attached?: number }> {
  let passId: string | undefined;
  /** 仮押さえに付けた件数 */
  let attached = 0;
  const result = await runAction(async () => {
    // 2026-12-23 尚樹「回数券トレーナーはたせない。あいみかおれ」→ 足せるのは管理者と野口さんだけ。
    // 管理者は今までどおり回数・金額を手で入れられる。
    // 管理者でない人は、メニュー（店舗／出張／英語の出張 → 人数・時間 → 回数）から選ぶだけ。
    // 金額と人数は、送られてきた値を使わず、サーバーが PASS_MENUS（HPの料金表と同じ）から決める。
    // 表に無い組み合わせ（「その他」・6回券など）は断る（管理者に頼んでもらう）。
    const me = await getCurrentMember();
    if (!me) throw new ActionError("ログインが必要です");
    if (!canAddSessionPass(me)) throw new ActionError("回数券を足せるのは、あいみさんと管理者だけです。");
    const customerId  = (formData.get("customerId")  as string)?.trim();
    let   totalCount  = parseInt((formData.get("totalCount") as string)?.trim(), 10);
    let   personCount = parseInt((formData.get("personCount") as string)?.trim(), 10) || 1;
    const purchasedAt = (formData.get("purchasedAt") as string)?.trim();
    const expiredAt   = (formData.get("expiredAt")   as string)?.trim() || undefined;
    const note        = (formData.get("note")        as string)?.trim() || undefined;
    const priceRaw    = (formData.get("price")       as string)?.trim();
    let   price       = priceRaw ? parseInt(priceRaw, 10) : undefined;

    if (!me.isAdmin) {
      const group = (formData.get("menuGroup") as string)?.trim();
      const label = (formData.get("menuLabel") as string)?.trim();
      const menu  = PASS_MENUS.find((m) => m.group === group && m.label === label);
      const hit   = menu?.prices.find((x) => x.count === totalCount);
      if (!menu || !hit) {
        throw new ActionError("メニューと回数をボタンで選んでください。表に無い回数券は、管理者に追加を頼んでください。");
      }
      totalCount = hit.count;
      personCount = menu.personCount;
      price = hit.amount;
    }

    if (!customerId || !totalCount || !purchasedAt) return;

    const pass = await addSessionPass({ customerId, totalCount, personCount, price, purchasedAt, expiredAt, note });
    passId = pass.id;
    // 先に日程だけ押さえてあった「仮押さえ」に、この回数券を日付の早い順で付ける。
    // ここが失敗しても回数券の追加そのものは成功させる（付かなかった回は、レッスンの編集から手で付けられる）。
    try { attached = await attachPendingLessonsToPass(pass); }
    catch (e) { console.error("[plans] 仮押さえへの回数券の付け替えに失敗", e); }
    revalidatePath("/master/customers"); // 審査中→在籍中に変わることがある
    revalidatePath("/plans");
    revalidatePath("/lessons/regular");
    revalidatePath("/schedule");
  });
  return result.ok ? { ok: true, passId, attached } : result;
}

export async function updateSessionPassAction(id: string, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    const totalCount  = parseInt((formData.get("totalCount")  as string)?.trim(), 10);
    const personCount = parseInt((formData.get("personCount") as string)?.trim(), 10) || 1;
    const purchasedAt = (formData.get("purchasedAt") as string)?.trim();
    const expiredAt   = (formData.get("expiredAt")   as string)?.trim() || null;
    const note        = (formData.get("note")        as string)?.trim() || null;
    const priceRaw    = (formData.get("price")       as string)?.trim();
    const price       = priceRaw ? parseInt(priceRaw, 10) : null;

    if (!totalCount || !purchasedAt) return;

    await updateSessionPass(id, { totalCount, personCount, price, purchasedAt, expiredAt, note });
    revalidatePath("/plans");
    revalidatePath("/lessons/regular");
  });
}

export async function deleteSessionPassAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    await deleteSessionPass(id);
    revalidatePath("/plans");
    revalidatePath("/lessons/regular");
  });
}

/**
 * その回数券をいつ使ったか（回数券の行の「使った日を見る」を押したときだけ読む。2026-12-25）。
 * ログインしている人ならだれでも（回数券の画面・スケジュールで見えているレッスンと同じ中身。金額は入れない）。
 */
export async function getPassUsageAction(passId: string): Promise<{ ok: true; rows: PassUsageRow[] } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: await localizeError("ログインが必要です") };
  if (!/^[0-9a-f-]{36}$/i.test(passId)) return { ok: false, error: await localizeError("回数券が見つかりません") };
  try {
    return { ok: true, rows: await getPassUsageRows(passId) };
  } catch (e) {
    console.error("[pass-usage]", e);
    return { ok: false, error: await localizeError("読み込めませんでした。もう一度押してください") };
  }
}
