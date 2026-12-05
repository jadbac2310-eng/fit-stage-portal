import type { Member } from "./members";
import { getMembers } from "./members";
import { scheduleLink, loginLink } from "./line-login";
import { jstDateLabel, jstTimeStr, notifyAdminsByLine, notifyMembersByLine, portalUrl } from "./line-notify";

/**
 * 「誰かがレッスンを登録した」ことを管理者のLINEへ知らせる。
 *
 * トレーナーが自分でレッスンを入れるため、オーナーがポータルを開かないと
 * 予定が増えたことに気づけなかった。登録した本人には送らない。
 *
 * LINE公式アカウントの無料枠（月200通）を使うので、
 * 一括登録は何件でも1通にまとめる。止めたいときは LINE_NOTIFY_LESSON=off。
 */

export interface NotifiableLesson {
  customerName: string;
  scheduledAt: string;
  course?: string;
  trainerName?: string;
  location?: string;
}

/** 本文に出す日時の件数。これを超えたぶんは「ほか○件」にまとめる */
const MAX_LISTED = 8;

function whenLine(iso: string): string {
  return `${jstDateLabel(iso)} ${jstTimeStr(iso)}`;
}

export async function notifyLessonAdded(
  registrant: Member,
  kindLabel: "レッスン" | "体験レッスン",
  lessons: NotifiableLesson[],
): Promise<void> {
  if (lessons.length === 0) return;

  // 一括登録は顧客・コース・担当が同じなので、1件目を代表として出す
  const first = lessons[0];
  const whens = lessons.map((l) => l.scheduledAt).sort();
  const shown = whens.slice(0, MAX_LISTED).map(whenLine);
  if (whens.length > MAX_LISTED) shown.push(`ほか${whens.length - MAX_LISTED}件`);

  const body = [
    lessons.length === 1
      ? `📝 ${kindLabel}が登録されました`
      : `📝 ${kindLabel}が${lessons.length}件登録されました`,
    `${first.customerName} 様${first.course ? `（${first.course}）` : ""}`,
    ...shown,
    first.location ? `＠${first.location}` : null,
    // 自分の担当ぶんを自分で入れることが多いので、登録者と同じなら繰り返さない
    first.trainerName && first.trainerName !== registrant.name ? `トレーナー: ${first.trainerName}` : null,
    `登録: ${registrant.name}`,
  ].filter(Boolean).join("\n");

  await notifyAdminsByLine((m) => `${body}${scheduleLink(m)}`, {
    exceptMemberId: registrant.id,
    kind: "lesson",
  });
}

/**
 * 成約が出たときのお知らせ。
 *
 * 成約の瞬間がいちばん気持ちいいので、そこは全員に届くようにする。
 * 数は月に数件なので、LINEの無料枠（月200通）を圧迫しない。
 * 止めたいときは環境変数 LINE_NOTIFY_CELEBRATE を off にする。
 */
export async function notifyContracted(input: {
  customerName: string;
  salesName?: string;
  trainerName?: string;
  byName?: string;
}): Promise<void> {
  const members = await getMembers();
  const lines = [
    "🎉 成約です！",
    `${input.customerName} さん`,
    input.salesName  ? `営業: ${input.salesName}`   : null,
    input.trainerName ? `トレーナー: ${input.trainerName}` : null,
    input.byName && input.byName !== input.salesName ? `記録: ${input.byName}` : null,
    "",
    portalUrl("/lessons/trial"),
  ].filter(Boolean).join("\n");

  await notifyMembersByLine(members.map((m) => m.id), lines, members, "celebrate");
}

/**
 * 顧客が作られたことをオーナー（尚樹）の LINE へ知らせる（2026-12-05 尚樹「顧客がつくられたりしたら俺に通知来るように」）。
 *
 * スタッフも体験レッスンの画面・同意の記録から顧客を作れるようにしたため。オーナー本人が作ったときは送らない。
 * HPのフォームから自動でできる顧客は、今までどおり体験予約・入会の通知が管理者に届くので、ここでは送らない。
 * 止めたいときは LINE_NOTIFY_LESSON=off（レッスン登録の通知と同じ扱い）。
 */
export async function notifyOwnerCustomerCreated(input: {
  customerName: string;
  by?: Member | null;
  via: string;
}): Promise<void> {
  try {
    const members = await getMembers();
    const ids = members.filter((m) => m.isOwner && m.id !== input.by?.id).map((m) => m.id);
    if (ids.length === 0) return;
    const body = [
      "👤 顧客が登録されました",
      `${input.customerName} 様`,
      `どこから: ${input.via}`,
      input.by ? `登録: ${input.by.name}` : null,
    ].filter(Boolean).join("\n");
    await notifyMembersByLine(ids, (m) => `${body}\n\n▶ 顧客を見る\n${loginLink(m, "/master/customers")}`, members, "lesson");
  } catch (e) {
    console.error("[line] notifyOwnerCustomerCreated 失敗", e);
  }
}
