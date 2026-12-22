import { NextRequest, NextResponse } from "next/server";
import { getMembers } from "@/lib/members";
import { collectNotifyItems } from "@/lib/schedule-items";
import { pushLineMessage } from "@/lib/line";
import { fetchSentKeys, markSent, jstDateLabel, jstTimeStr, staffNotifyEnabled, canNotifyByLine } from "@/lib/line-notify";
import { scheduleLink } from "@/lib/line-login";
import { checkMailAgentHeartbeat } from "@/lib/ai-mail";

import { runSurveys } from "@/lib/surveys";
import { jstParts } from "@/lib/daily-reminders";
import { collectTomorrowByMember, formatDigest, digestRef, digestHour, tomorrowDigestEnabled, DIGEST_KIND } from "@/lib/tomorrow-digest";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REMINDER_MIN = Number(process.env.LINE_REMINDER_MINUTES ?? "30");

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}` || req.nextUrl.searchParams.get("secret") === secret;
}

// 予定の開始 REMINDER_MIN 分前にリマインドを送る。数分おきに叩かれる前提（重複は送信済みログで防止）。
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // AIメール担当（VPS のワーカー）が止まっていないか。リマインドを止めていても見る（2026-11-21）
  await checkMailAgentHeartbeat().catch((e) => console.error("[line-reminders] AIメール担当の確認で失敗", e));
  // お客さまアンケート（2026-12-18〜。lib/surveys.ts）。体験の当日の夜・毎月1日に作って、メールのあるお客様へ送る。
  // スタッフへの LINE を止めていても動く（止めるときは CUSTOMER_SURVEY=off）。何度呼ばれても二重にならない
  await runSurveys().catch((e) => console.error("[line-reminders] アンケートで失敗", e));
  // 「明日の予定です」を夜19時台に1人1通（2026-12-22。lib/tomorrow-digest.ts）。オーナーは18時の店舗の知らせと一緒に送るので除く
  const digest = await sendTomorrowDigest().catch((e) => { console.error("[line-reminders] 明日の予定で失敗", e); return -1; });
  // 既定は有効。無料枠(月200通)が苦しいときは LINE_NOTIFY_REMINDER=off で全員ぶん止められる。
  // 担当者ごとに止めたいときは、担当者マスタの「レッスンのリマインドを受け取る」を外す（下のループで見る）。
  if (!staffNotifyEnabled("reminder")) return NextResponse.json({ ok: true, sent: 0, disabled: true, digest });

  const now = Date.now();
  const windowMs = REMINDER_MIN * 60 * 1000;
  // 終日は対象外。個人予定は notify=false（通知オフ）のものを除外。
  // 今から REMINDER_MIN 分先までに始まるものだけ読む（全件は読まない）
  const items = (await collectNotifyItems(new Date(now).toISOString(), new Date(now + windowMs + 60_000).toISOString())).filter((it) => {
    if (it.allDay || it.notify === false) return false;
    const delta = new Date(it.startAt).getTime() - now;
    return delta > 0 && delta <= windowMs;
  });
  if (items.length === 0) return NextResponse.json({ ok: true, sent: 0, digest });

  const members = await getMembers();
  const memberById = new Map(members.map((m) => [m.id, m]));
  const sent = await fetchSentKeys("reminder", items.map((it) => it.ref));

  let count = 0;
  for (const it of items) {
    // 実際の残り時間を表示（固定文言だと直前登録などで実態とズレるため）
    const mins = Math.max(1, Math.round((new Date(it.startAt).getTime() - now) / 60000));
    const body = `⏰ まもなく予定です（あと約${mins}分）\n${it.title}\n${jstDateLabel(it.startAt)} ${jstTimeStr(it.startAt)}${it.location ? `\n＠${it.location}` : ""}`;
    for (const mid of new Set(it.recipientIds)) {
      const member = memberById.get(mid);
      // レッスンのリマインドを切っている担当者には送らない
      if (!member || !canNotifyByLine(member) || !member.lessonReminder || sent.has(`${it.ref}__${mid}`)) continue;
      const r = await pushLineMessage(member.lineUserId!, body + scheduleLink(member));
      if (r.ok) { await markSent("reminder", it.ref, mid); count++; }
    }
  }
  return NextResponse.json({ ok: true, sent: count, digest });
}

/** 19時台（TOMORROW_DIGEST_HOUR）以降の最初の呼び出しで、明日の予定を各自に送る。送った人数を返す */
async function sendTomorrowDigest(): Promise<number> {
  if (!tomorrowDigestEnabled()) return 0;
  const now = new Date();
  if (jstParts(now).hour < digestHour()) return 0;
  const { date, byMember } = await collectTomorrowByMember(now);
  if (byMember.size === 0) return 0;
  const ref = digestRef(date);
  const sent = await fetchSentKeys(DIGEST_KIND, [ref]);
  const members = await getMembers();
  let count = 0;
  for (const m of members) {
    const items = byMember.get(m.id);
    if (!items || items.length === 0 || m.isOwner) continue;
    if (!canNotifyByLine(m) || !m.lessonReminder || sent.has(`${ref}__${m.id}`)) continue;
    const r = await pushLineMessage(m.lineUserId!, formatDigest(date, items) + scheduleLink(m));
    if (r.ok) { await markSent(DIGEST_KIND, ref, m.id); count++; }
  }
  return count;
}
