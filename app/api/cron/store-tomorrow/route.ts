import { NextRequest, NextResponse } from "next/server";
import { getMembers } from "@/lib/members";
import { getLessons } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getStores } from "@/lib/stores";
import { pushLineMessage } from "@/lib/line";
import { fetchSentKeys, markSent, canNotifyByLine, jstDateStr, jstDateLabel, jstTimeStr } from "@/lib/line-notify";
import { scheduleLink } from "@/lib/line-login";
import { jstParts } from "@/lib/daily-reminders";
import { notifyUnconfirmedTrials, trialUnconfirmedEnabled } from "@/lib/trial-unconfirmed";
import { collectTomorrowByMember, formatDigest, digestRef, tomorrowDigestEnabled, DIGEST_KIND } from "@/lib/tomorrow-digest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 庄内店・曽根城山店の「明日のレッスン」を、前日18時に代表へLINEで知らせる。
 *
 * ・対象の店舗は STORE_TOMORROW_STORES（店舗名の一部をカンマ区切り。既定 "庄内,曽根"）
 * ・宛先は STORE_TOMORROW_NOTIFY_MEMBER_IDS（既定はオーナー）
 * ・時刻は STORE_TOMORROW_HOUR（日本時間の何時台か。既定 18）
 * ・LINE_NOTIFY_STORE_TOMORROW=off で止める
 *
 * Vercel の cron（1日1回・指定の1時間のどこか）から呼ばれる。数分おきに叩かれても、
 * 送信済みログ（line_notifications）で1日1通に収まる。明日その2店舗にレッスンが無い日は何も送らない。
 *
 * 同じ時刻に、明日の体験で「予約を確認しました」が押されていない人も知らせる（lib/trial-unconfirmed.ts。
 * LINE_NOTIFY_TRIAL_UNCONFIRMED=off で止める。店舗レッスンの知らせを止めても、こちらは動く）。
 *
 * 2026-12-22〜：オーナーには、自分の「明日の予定です」（lib/tomorrow-digest.ts）も同じ1通にまとめる
 * （尚樹「俺は18時にまとめて」）。店舗レッスンが無い日でも、自分の予定があれば送る。
 */
const SEND_HOUR = Number(process.env.STORE_TOMORROW_HOUR ?? "18");
const STORE_KEYS = (process.env.STORE_TOMORROW_STORES ?? "庄内,曽根").split(",").map((s) => s.trim()).filter(Boolean);

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}` || req.nextUrl.searchParams.get("secret") === secret;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const now = new Date();
  const fromVercelCron = req.headers.get("x-vercel-cron-schedule") !== null;
  if (!fromVercelCron && jstParts(now).hour < SEND_HOUR) {
    return NextResponse.json({ ok: true, sent: 0, waiting: true });
  }

  let unconfirmed: { sent: number; trials: number } | { error: string } | "off" = "off";
  if (trialUnconfirmedEnabled()) {
    try {
      unconfirmed = await notifyUnconfirmedTrials(now);
    } catch (e) {
      console.error("[store-tomorrow] 未確認の体験の知らせに失敗", e);
      unconfirmed = { error: e instanceof Error ? e.message : String(e) };
    }
  }
  const store = await storeTomorrow(now);
  return NextResponse.json({ ok: true, ...store, unconfirmed });
}

async function storeTomorrow(now: Date): Promise<Record<string, unknown>> {
  // 店舗レッスンの知らせを止めても、オーナーの「明日の予定です」は送る（2026-12-22）
  const storeOff = (process.env.LINE_NOTIFY_STORE_TOMORROW ?? "").trim().toLowerCase() === "off";

  const today = jstDateStr(now);
  const tomorrow = jstDateStr(now.getTime() + 24 * 3600 * 1000);
  const [members, stores, lessons, trials] = await Promise.all([
    getMembers(), getStores(), getLessons(today), getTrialLessons(today),
  ]);

  const targetStores = storeOff ? [] : stores.filter((s) => STORE_KEYS.some((k) => s.name.includes(k)));
  const storeName = new Map(targetStores.map((s) => [s.id, s.name]));

  type Row = { storeId: string; at: string; who: string; trainer: string };
  const rows: Row[] = [];
  for (const l of lessons) {
    if (!l.storeId || !storeName.has(l.storeId) || l.status === "cancelled" || jstDateStr(l.scheduledAt) !== tomorrow) continue;
    rows.push({ storeId: l.storeId, at: l.scheduledAt, who: l.customerName, trainer: l.trainerMemberName ?? "担当未設定" });
  }
  for (const t of trials) {
    if (!t.storeId || !storeName.has(t.storeId) || t.status === "cancelled" || jstDateStr(t.scheduledAt) !== tomorrow) continue;
    rows.push({ storeId: t.storeId, at: t.scheduledAt, who: `${t.customerName}（体験）`, trainer: t.trainerMemberName ?? "担当未設定" });
  }
  // 店舗ごと・時刻順にまとめる（明日その2店舗にレッスンが無ければ空）
  const lines: string[] = rows.length > 0 ? [`🏠 明日 ${jstDateLabel(`${tomorrow}T00:00:00+09:00`)} の店舗レッスン`] : [];
  for (const s of targetStores) {
    const mine = rows.filter((r) => r.storeId === s.id).sort((a, b) => a.at.localeCompare(b.at));
    if (mine.length === 0) continue;
    lines.push(`\n■ ${s.name}（${mine.length}件）`);
    for (const r of mine) lines.push(`${jstTimeStr(r.at)} ${r.who}／${r.trainer}`);
  }
  const storeText = lines.join("\n");

  // 宛先：指定があればその人たち、無ければオーナー
  const ids = (process.env.STORE_TOMORROW_NOTIFY_MEMBER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const recipients = ids.length > 0 ? members.filter((m) => ids.includes(m.id)) : members.filter((m) => m.isOwner);
  const ref = `store-tomorrow:${tomorrow}`;
  const sent = await fetchSentKeys("store-tomorrow", [ref]);

  // オーナーには自分の「明日の予定です」も1通にまとめる（2026-12-22）
  const digestOn = tomorrowDigestEnabled();
  const mine = digestOn ? await collectTomorrowByMember(now) : null;
  const dRef = digestRef(tomorrow);
  const dSent = digestOn ? await fetchSentKeys(DIGEST_KIND, [dRef]) : new Set<string>();
  const owners = members.filter((m) => m.isOwner);
  const targets = [...recipients, ...owners.filter((o) => !recipients.some((r) => r.id === o.id))];

  let count = 0;
  for (const m of targets) {
    if (!canNotifyByLine(m)) continue;
    const storePart = recipients.some((r) => r.id === m.id) && storeText && !sent.has(`${ref}__${m.id}`) ? storeText : "";
    const items = m.isOwner && m.lessonReminder && mine && !dSent.has(`${dRef}__${m.id}`) ? mine.byMember.get(m.id) ?? [] : [];
    const parts = [items.length > 0 ? formatDigest(tomorrow, items) : "", storePart].filter(Boolean);
    if (parts.length === 0) continue;
    const res = await pushLineMessage(m.lineUserId!, parts.join("\n\n") + scheduleLink(m));
    if (!res.ok) continue;
    if (storePart) await markSent("store-tomorrow", ref, m.id);
    if (items.length > 0) await markSent(DIGEST_KIND, dRef, m.id);
    count++;
  }
  return { sent: count, lessons: rows.length };
}
