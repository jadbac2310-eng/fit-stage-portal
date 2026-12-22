// 前日18時の「明日の予定」LINE（2026-12-22 尚樹）。
//
// ・代表（is_owner）：明日の全員分のレッスン・体験を、場所ごとに1通（庄内店・曽根城山店 → レンタルジム → ほかの店舗 →
//   出張 → オンライン）＋自分の個人予定。尚樹「庄内とソネ、あとレンタルジムが入ってる通知は欲しい」「どうせ送れたら全部」。
// ・受付（担当者マスタの「日本語／英語のお客さまの LINE の通知」がオンの人。今はあいみさん・サム。12/22 尚樹「サムにも」）：自分の分を1通。
//   予約の確認・同意がまだの体験は、あいみさんには日本語のお客さま、サムには英語のお客さま（顧客の「英語の料金を使い始める日」が入っている人）の分。
//   面談・商談（個人予定の作成者・参加者）／担当営業の体験／調整担当・獲得者のお客さまのレッスン、
//   ＋明日の体験で「予約を確認しました」がまだの人（電話番号つき）、＋確認事項の同意が届いていない人。
//   尚樹「同意してもらってなかったらその旨とか、面談が入ってたら面談とか」。
// ・トレーナーには送らない（尚樹「基本的にいらない」）。
// ・どちらも /api/cron/store-tomorrow（18時台）から。重複は line_notifications（kind `tomorrow-digest`、ref `tomorrow-digest:YYYY-MM-DD`）。
// ・止めるときは Vercel に TOMORROW_DIGEST=off（代表の店舗の知らせだけは LINE_NOTIFY_STORE_TOMORROW のまま残る）。
import { getLessonsInRange } from "./lessons";
import { getTrialLessonsInRange } from "./trial-lessons";
import { getPersonalEventsInRange } from "./personal-events";
import { getStores } from "./stores";
import { getRentalGyms } from "./rental-gyms";
import { getConsentRecords } from "./consent-records";
import { createAdminClient } from "./supabase";
import { coordinatorFor } from "./commission-roles";
import { collectUnconfirmedRows, buildUnconfirmedMessage } from "./trial-unconfirmed";
import { jstDateStr, jstDateLabel, jstTimeStr } from "./line-notify";
import type { Lesson } from "./lessons-types";
import type { TrialLesson } from "./trial-lessons-types";

export const DIGEST_KIND = "tomorrow-digest";

export function tomorrowDigestEnabled(): boolean {
  return (process.env.TOMORROW_DIGEST ?? "").trim().toLowerCase() !== "off";
}
export function digestRef(date: string): string {
  return `${DIGEST_KIND}:${date}`;
}

/** 日本時間で「明日」の 'YYYY-MM-DD' と、その日の [0時, 翌0時) の ISO */
export function tomorrowRange(now: Date): { date: string; fromIso: string; toIso: string } {
  const date = jstDateStr(now.getTime() + 24 * 3600 * 1000);
  const from = new Date(`${date}T00:00:00+09:00`);
  return { date, fromIso: from.toISOString(), toIso: new Date(from.getTime() + 24 * 3600 * 1000).toISOString() };
}

export interface DigestLine { startAt: string; allDay?: boolean; text: string }
export interface DigestGroup { title: string; lines: DigestLine[] }

function sortLines(lines: DigestLine[]): DigestLine[] {
  return [...lines].sort((a, b) => (!!a.allDay !== !!b.allDay ? (a.allDay ? -1 : 1) : a.startAt.localeCompare(b.startAt)));
}
function lineText(l: DigestLine): string {
  return `${l.allDay ? "終日" : jstTimeStr(l.startAt)} ${l.text}`;
}

/** 見出し＋グループ（空のグループは出さない）。全部空なら空文字 */
export function formatGroups(header: string, groups: DigestGroup[]): string {
  const used = groups.filter((g) => g.lines.length > 0);
  if (used.length === 0) return "";
  const out = [header];
  for (const g of used) {
    out.push("", `■ ${g.title}（${g.lines.length}件）`);
    for (const l of sortLines(g.lines)) out.push(lineText(l));
  }
  return out.join("\n");
}

/** 場所の分け方：庄内・曽根 → レンタルジム → ほかの店舗 → 出張 → オンライン */
export const PRIORITY_STORE_KEYS = ["庄内", "曽根"];
export function placeRank(kind: "priority-store" | "rental" | "store" | "onsite" | "online"): number {
  return { "priority-store": 0, rental: 1, store: 2, onsite: 3, online: 4 }[kind];
}

interface TomorrowData {
  date: string;
  lessons: Lesson[];
  trials: TrialLesson[];
  events: Awaited<ReturnType<typeof getPersonalEventsInRange>>;
}

async function loadTomorrow(now: Date): Promise<TomorrowData> {
  const { date, fromIso, toIso } = tomorrowRange(now);
  const [events, lessons, trials] = await Promise.all([
    getPersonalEventsInRange(fromIso, toIso),
    getLessonsInRange(fromIso, toIso),
    getTrialLessonsInRange(fromIso, toIso),
  ]);
  return {
    date,
    lessons: lessons.filter((l) => l.status !== "cancelled" && l.status !== "cancelled_same_day" && jstDateStr(l.scheduledAt) === date),
    trials: trials.filter((t) => t.status !== "cancelled" && jstDateStr(t.scheduledAt) === date),
    events: events.filter((e) => e.allDay || jstDateStr(e.startAt) === date),
  };
}

function eventLines(d: TomorrowData, memberId: string): DigestLine[] {
  return d.events
    .filter((e) => e.memberId === memberId || e.participantIds.includes(memberId))
    .map((e) => ({ startAt: e.startAt, allDay: e.allDay, text: `${e.title}${e.location ? `＠${e.location}` : ""}` }));
}

/** 代表向け：明日の全員分を場所ごとに＋自分の個人予定 */
export async function buildOwnerDigest(now: Date, ownerId: string): Promise<string> {
  const d = await loadTomorrow(now);
  const [stores, gyms] = await Promise.all([getStores().catch(() => []), getRentalGyms().catch(() => [])]);
  const storeName = new Map(stores.map((s) => [s.id, s.name]));
  const gymName = new Map(gyms.map((g) => [g.id, g.name]));

  const groups = new Map<string, { rank: number; group: DigestGroup }>();
  const put = (key: string, rank: number, title: string, l: DigestLine) => {
    const e = groups.get(key) ?? { rank, group: { title, lines: [] } };
    e.group.lines.push(l);
    groups.set(key, e);
  };
  const place = (x: { storeId?: string; rentalGymId?: string; deliveryMode: string; location?: string }) => {
    if (x.storeId && storeName.has(x.storeId)) {
      const name = storeName.get(x.storeId)!;
      const pri = PRIORITY_STORE_KEYS.some((k) => name.includes(k));
      return { key: `store:${x.storeId}`, rank: placeRank(pri ? "priority-store" : "store"), title: name };
    }
    if (x.rentalGymId) return { key: `gym:${x.rentalGymId}`, rank: placeRank("rental"), title: `レンタルジム：${gymName.get(x.rentalGymId) ?? "（名前なし）"}` };
    if (x.deliveryMode === "online") return { key: "online", rank: placeRank("online"), title: "オンライン" };
    if (x.deliveryMode === "store") return { key: "store:none", rank: placeRank("store"), title: "店舗（店舗の指定なし）" };
    return { key: "onsite", rank: placeRank("onsite"), title: "出張" };
  };
  for (const l of d.lessons) {
    const p = place(l);
    const where = p.key === "onsite" && l.location ? `＠${l.location}` : "";
    put(p.key, p.rank, p.title, { startAt: l.scheduledAt, text: `${l.customerName}／${l.trainerMemberName ?? "担当未設定"}${where}` });
  }
  for (const t of d.trials) {
    const p = place(t);
    const where = p.key === "onsite" && t.location ? `＠${t.location}` : "";
    put(p.key, p.rank, p.title, { startAt: t.scheduledAt, text: `${t.customerName}（体験）／${t.trainerMemberName ?? "担当未設定"}${where}` });
  }
  const ordered = [...groups.values()].sort((a, b) => a.rank - b.rank || a.group.title.localeCompare(b.group.title)).map((g) => g.group);
  const mine = eventLines(d, ownerId);
  if (mine.length > 0) ordered.push({ title: "自分の予定", lines: mine });
  const count = d.lessons.length + d.trials.length;
  return formatGroups(`📅 明日 ${jstDateLabel(`${d.date}T00:00:00+09:00`)} の予定（レッスン・体験 ${count}件）`, ordered);
}

/** 明日の体験で、確認事項の同意が届いていない人（同意の記録に、そのお客さまの記録が1つも無い） */
export function trialsWithoutConsent(
  trials: TrialLesson[],
  records: { customerId?: string; fullName: string }[],
): TrialLesson[] {
  const norm = (s: string) => s.replace(/[\s　]/g, "");
  const ids = new Set(records.map((r) => r.customerId).filter(Boolean));
  const names = new Set(records.filter((r) => !r.customerId).map((r) => norm(r.fullName)));
  return trials.filter((t) => !ids.has(t.customerId) && !names.has(norm(t.customerName)));
}

/** 英語のお客さまか（顧客の「英語の料金を使い始める日」が入っている人）で、受付の担当の言葉に合う行だけ残す */
export function forLangs<T>(rows: T[], customerOf: (r: T) => string, englishIds: Set<string>, langs: { ja: boolean; en: boolean }): T[] {
  return rows.filter((r) => (englishIds.has(customerOf(r)) ? langs.en : langs.ja));
}

/** 受付向け：自分の分＋予約の確認がまだ＋同意がまだ（確認・同意は、担当の言葉〈日本語／英語のお客さま〉の分だけ。自分が担当トレーナーの体験は、別の知らせで届くので除く） */
export async function buildReceptionDigest(now: Date, memberId: string, langs: { ja: boolean; en: boolean } = { ja: true, en: false }): Promise<string> {
  const d = await loadTomorrow(now);
  const sb = createAdminClient();
  const month = d.date.slice(0, 7);
  const customerIds = [...new Set(d.lessons.map((l) => l.customerId))];
  const trialCustomerIds = [...new Set(d.trials.map((t) => t.customerId))];
  const [acqRes, coordRes, consents, unconfirmedAll, engRes] = await Promise.all([
    customerIds.length ? sb.from("customers").select("id, acquirer_member_id").in("id", customerIds) : Promise.resolve({ data: [] }),
    customerIds.length ? sb.from("customer_coordinators").select("customer_id, member_id, start_month").in("customer_id", customerIds) : Promise.resolve({ data: [] }),
    getConsentRecords(),
    collectUnconfirmedRows(now),
    trialCustomerIds.length ? sb.from("customers").select("id, english_price_from").in("id", trialCustomerIds) : Promise.resolve({ data: [] }),
  ]);
  const englishIds = new Set(((engRes.data ?? []) as { id: string; english_price_from: string | null }[])
    .filter((r) => !!r.english_price_from).map((r) => r.id));
  const unconfirmed = forLangs(unconfirmedAll, (r) => r.trial.customerId, englishIds, langs)
    .filter((r) => r.trial.trainerMemberId !== memberId);
  const acquirer = new Map(((acqRes.data ?? []) as { id: string; acquirer_member_id: string | null }[]).map((r) => [r.id, r.acquirer_member_id]));
  const coordinators = ((coordRes.data ?? []) as { customer_id: string; member_id: string | null; start_month: string }[])
    .map((r) => ({ customerId: r.customer_id, memberId: r.member_id, startMonth: r.start_month }));

  const mine: DigestLine[] = [...eventLines(d, memberId)];
  for (const t of d.trials) {
    if (t.salesMemberId === memberId) mine.push({ startAt: t.scheduledAt, text: `${t.customerName}（体験）／${t.trainerMemberName ?? "担当未設定"}` });
  }
  for (const l of d.lessons) {
    const coord = coordinatorFor(l.customerId, month, { coordinators }) === memberId;
    const acq = acquirer.get(l.customerId) === memberId;
    if (coord || acq) mine.push({ startAt: l.scheduledAt, text: `${l.customerName} レッスン／${l.trainerMemberName ?? "担当未設定"}` });
  }

  const label = jstDateLabel(`${d.date}T00:00:00+09:00`);
  const parts: string[] = [];
  const mineText = formatGroups(`📅 明日 ${label} の予定です`, [{ title: "あなたの予定", lines: mine }]);
  if (mineText) parts.push(mineText);
  if (unconfirmed.length > 0) parts.push(buildUnconfirmedMessage(label, unconfirmed));
  const noConsent = consents.ready ? forLangs(trialsWithoutConsent(d.trials, consents.records), (t) => t.customerId, englishIds, langs) : [];
  if (noConsent.length > 0) {
    const lines = [`📝 明日 ${label} の体験で、確認事項の同意がまだ届いていない方（${noConsent.length}件）`];
    for (const t of [...noConsent].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))) {
      lines.push(`${jstTimeStr(t.scheduledAt)} ${t.customerName} 様／${t.trainerMemberName ?? "担当未設定"}`);
    }
    lines.push(langs.en && !langs.ja
      ? "同意のリンク（https://www.fitstage.jp/en/consent/?agree=1）を送ってください。"
      : langs.ja && !langs.en
        ? "同意のリンク（https://www.fitstage.jp/consent/?agree=1）を送ってください。"
        : "同意のリンク（日本語 https://www.fitstage.jp/consent/?agree=1 ／英語 https://www.fitstage.jp/en/consent/?agree=1）を送ってください。");
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n");
}
