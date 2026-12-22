// 「明日の予定です」を、前日に1人1通の LINE でまとめて送る（2026-12-22 尚樹
// 「前日の7時に明日の予定ですっていう感じに送るようにしようか。毎回その都度送るのはちょっと通知多すぎるので、
//  プラスそれは通知を取ってる人間だけ」→「各自に自分の分だけ」「俺は18時にまとめて（店舗の知らせと一緒に）」）。
//
// ・宛先：LINE をポータルにつないでいて、担当者マスタの「レッスンのリマインドを受け取る」がオンの人だけ。
// ・中身：その人の明日の分だけ（レッスン＝担当トレーナー、体験＝担当トレーナーと担当営業、個人予定＝作成者と参加者）。
//         キャンセル・当日キャンセルのレッスン、キャンセルの体験、通知オフの個人予定は入れない。
// ・明日の予定が無い人には送らない。
// ・時刻：オーナー以外は夜19時台（/api/cron/line-reminders。数分おきに呼ばれる）。
//         オーナーは18時台に「明日の店舗レッスン」と1通にまとめる（/api/cron/store-tomorrow）。
// ・重複は line_notifications（kind `tomorrow-digest`、ref `tomorrow-digest:YYYY-MM-DD`）で防ぐ。
// ・止めるときは Vercel に TOMORROW_DIGEST=off。時刻は TOMORROW_DIGEST_HOUR（既定 19）。
import { getLessonsInRange } from "./lessons";
import { getTrialLessonsInRange } from "./trial-lessons";
import { getPersonalEventsInRange } from "./personal-events";
import { jstDateStr, jstDateLabel, jstTimeStr } from "./line-notify";

export const DIGEST_KIND = "tomorrow-digest";

export interface DigestItem {
  startAt:  string;   // ISO
  allDay:   boolean;
  title:    string;
  location?: string;
}

export function tomorrowDigestEnabled(): boolean {
  return (process.env.TOMORROW_DIGEST ?? "").trim().toLowerCase() !== "off";
}
export function digestHour(): number {
  const h = Number(process.env.TOMORROW_DIGEST_HOUR ?? "19");
  return Number.isFinite(h) ? h : 19;
}

/** 日本時間で「明日」の 'YYYY-MM-DD' と、その日の [0時, 翌0時) の ISO */
export function tomorrowRange(now: Date): { date: string; fromIso: string; toIso: string } {
  const date = jstDateStr(now.getTime() + 24 * 3600 * 1000);
  const from = new Date(`${date}T00:00:00+09:00`);
  return { date, fromIso: from.toISOString(), toIso: new Date(from.getTime() + 24 * 3600 * 1000).toISOString() };
}
export function digestRef(date: string): string {
  return `${DIGEST_KIND}:${date}`;
}

/** 明日の予定を、受け取る人ごとにまとめる（担当者id → 予定の一覧） */
export async function collectTomorrowByMember(now: Date): Promise<{ date: string; byMember: Map<string, DigestItem[]> }> {
  const { date, fromIso, toIso } = tomorrowRange(now);
  const [events, lessons, trials] = await Promise.all([
    getPersonalEventsInRange(fromIso, toIso),
    getLessonsInRange(fromIso, toIso),
    getTrialLessonsInRange(fromIso, toIso),
  ]);
  const byMember = new Map<string, DigestItem[]>();
  const add = (ids: (string | null | undefined)[], it: DigestItem) => {
    for (const id of new Set(ids.filter((v): v is string => !!v))) {
      const list = byMember.get(id) ?? [];
      list.push(it);
      byMember.set(id, list);
    }
  };
  for (const e of events) {
    if (e.notify === false) continue;
    // 期間の境目にかかる予定を読んだときのために、日付でも確かめる
    if (!e.allDay && jstDateStr(e.startAt) !== date) continue;
    add([e.memberId, ...e.participantIds], { startAt: e.startAt, allDay: e.allDay, title: e.title, location: e.location });
  }
  for (const l of lessons) {
    if (l.status === "cancelled" || l.status === "cancelled_same_day" || jstDateStr(l.scheduledAt) !== date) continue;
    add([l.trainerMemberId], { startAt: l.scheduledAt, allDay: false, title: `${l.customerName} レッスン`, location: l.location });
  }
  for (const t of trials) {
    if (t.status === "cancelled" || jstDateStr(t.scheduledAt) !== date) continue;
    add([t.trainerMemberId, t.salesMemberId], { startAt: t.scheduledAt, allDay: false, title: `${t.customerName} 体験`, location: t.location });
  }
  return { date, byMember };
}

/** 1人分の本文。終日の予定を先に、ほかは時刻順。 */
export function formatDigest(date: string, items: DigestItem[]): string {
  const sorted = [...items].sort((a, b) =>
    a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : a.startAt.localeCompare(b.startAt));
  const lines = [`📅 明日 ${jstDateLabel(`${date}T00:00:00+09:00`)} の予定です（${sorted.length}件）`];
  for (const it of sorted) {
    const when = it.allDay ? "終日" : jstTimeStr(it.startAt);
    lines.push(`${when} ${it.title}${it.location ? `＠${it.location}` : ""}`);
  }
  return lines.join("\n");
}
