"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMember } from "@/lib/members";
import { setCommissionPayoutStep } from "@/lib/commission-payouts";
import type { PayoutStep } from "@/lib/commission-payouts-types";
import { logActivity } from "@/lib/activity-logs";
import { loadTrainerStatementsForMonths } from "@/lib/commission-statement-load";
import { getCommissionPayouts } from "@/lib/commission-payouts";
import { buildPayoutTodos } from "@/lib/commission-payouts-types";
import { buildStatementLineText, statementLineStateOf, statementPdfPath } from "@/lib/commission-statement-line";
import { loginLink } from "@/lib/line-login";
import { pushLineMessage } from "@/lib/line";
import { jstParts } from "@/lib/daily-reminders";

/**
 * 「明細を送った」「振り込んだ」の印を付ける／外す。代表か管理者だけ。
 * 失敗の理由は文字で返す（投げると本番では伏せられて、押しても何も起きないように見えるため）。
 */
export async function setCommissionPayoutStepAction(
  memberId: string, memberName: string, month: string, step: PayoutStep, done: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me?.isOwner && !me?.isAdmin) return { ok: false, error: "権限がありません" };
  if (!memberId || !/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "対象が分かりませんでした。画面を読み込み直してください" };
  try {
    await setCommissionPayoutStep(memberId, month, step, done);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "保存できませんでした" };
  }
  const what = step === "statement" ? "明細を送った" : "振り込んだ";
  await logActivity({
    action: "update", entityType: "commission_payout", entityId: memberId,
    summary: `コミッション ${month}：${memberName} ${what}${done ? "" : "（印を外した）"}`,
  });
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * コミッション明細を、その人の LINE に送る（2026-12-25 尚樹「ボタンで」）。代表か管理者だけ。
 *
 * 送るのは「文＋明細の PDF を開くリンク」（LINE は PDF のファイルを送れない）。リンクは本人だけが開ける。
 * 金額と振込日は、画面から受け取らず、ここで明細を作り直して出す（箱・明細の画面と同じ関数）。
 * 送れたら「明細を送った」の印を付ける。
 */
export async function sendCommissionStatementLineAction(
  memberId: string, month: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me?.isOwner && !me?.isAdmin) return { ok: false, error: "権限がありません" };
  if (!memberId || !/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "対象が分かりませんでした。画面を読み込み直してください" };
  try {
    const [{ byMonth, members }, payouts] = await Promise.all([
      loadTrainerStatementsForMonths([month]),
      getCommissionPayouts(month),
    ]);
    const member = members.find((m) => m.id === memberId);
    if (!member) return { ok: false, error: "担当者が見つかりませんでした" };
    const state = statementLineStateOf(member);
    if (state === "noLine") return { ok: false, error: "この人は LINE をポータルに連携していません（または通知を切っています）" };
    if (state === "noLogin") return { ok: false, error: "この人はポータルのログインが無いので、明細のリンクを開けません" };
    const payDays = Object.fromEntries(members.map((m) => [m.id, m.commissionPayDay]));
    const todo = buildPayoutTodos(byMonth[month] ?? [], month, payDays, payouts.rows).find((t) => t.memberId === memberId);
    if (!todo) return { ok: false, error: "この月に払うコミッションがありません" };
    const p = jstParts(new Date());
    const today = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
    const text = buildStatementLineText({
      month, payable: todo.payable, payDate: todo.payDate, paid: todo.paid, today,
      link: loginLink(member, statementPdfPath(memberId, month)),
    });
    const sent = await pushLineMessage(member.lineUserId!, text);
    if (!sent.ok) return { ok: false, error: "LINE を送れませんでした。少し置いてもう一度押してください" };
    if (payouts.ready) await setCommissionPayoutStep(memberId, month, "statement", true);
    await logActivity({
      action: "update", entityType: "commission_payout", entityId: memberId,
      summary: `コミッション ${month}：${member.name} に明細を LINE で送った（¥${todo.payable.toLocaleString("ja-JP")}）`,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "送れませんでした" };
  }
  revalidatePath("/dashboard");
  revalidatePath("/commissions/statement");
  return { ok: true };
}
