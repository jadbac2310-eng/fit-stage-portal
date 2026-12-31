/**
 * 2027年1月からの報酬の計算（計算だけ。DB・ネットにはつながない）。2026-12-21 尚樹「進めて」。
 * もとの決まりは HP の CLAUDE.md・ポータル AGENTS.md の「2027年1月からの報酬」と、尚樹の「FIT STAGE 報酬条件まとめ」第2部・第3部。
 *
 * - お客様ごとに3つの役割：担当トレーナー（レッスンごと）・獲得者（お客様ごと）・調整担当（お客様ごと・月ごとの履歴）
 * - 計算のもと base = 1回の料金 − max(0, 場所代 − 基準)。基準は 2,000円（90分のレッスンは 3,000円）
 * - 場所代は レンタルジム代＋店舗の利用料＋アヴニールの利用料。FCT へのマージン（fct_store_fee）は入れない
 * - 1円未満は切り捨て
 * - 12月までのレッスンは今までの計算（lib/commissions.ts）のまま。ここは 2027-01-01（日本時間）以降の回だけ
 */

/** 新しい計算を使い始める月（日本時間） */
export const NEW_RULES_FROM_MONTH = "2027-01";

/**
 * 調整担当の5%だけ、1月より前から付ける人（2026-12-22 尚樹「アイミの受付のフィーつけたってな。もう今月から」）。
 * 12月は調整担当の通常の割合（5%）だけ。達成後の割合・獲得者は 2027-01 から。もとはレッスン料そのまま（場所代は引かない＝12月の計算と同じ）。
 */
export const EARLY_COORDINATOR_FROM: Record<string, string> = {
  "f8f24131-e149-47bb-99d1-cff42d8f9640": "2026-12", // 野口愛美
};

/**
 * 獲得者の割合を、お客様ごとに決めているもの（お客様 id → %。オンラインには付けない）。
 * 2026-12-31 尚樹「つけて良い。今と同じ割合で良い」：12月までの営業の10%を、1月からも獲得者として同じ10%で続ける1人。
 */
export const ACQUIRER_RATE_BY_CUSTOMER: Record<string, number> = {
  "3fb08b9c-5f2d-4bb0-a368-fb6f59d765cd": 10,
};

/** 割合などの数字（commission_settings。表が無いときはこの値） */
export interface RoleSettings {
  trainerRate: number;          // 担当トレーナー（%）
  acquirerOnsiteRate: number;   // 獲得者・出張
  acquirerStoreRate: number;    // 獲得者・店舗
  coordRate: number;            // 調整担当・通常
  coordBoostOnsiteRate: number; // 調整担当・達成後・出張
  coordBoostStoreRate: number;  // 調整担当・達成後・店舗
  onlineTrainerRate: number;    // オンライン・担当トレーナー
  venueThreshold60: number;     // 場所代の基準（円）
  venueThreshold90: number;     // 90分レッスンの場所代の基準（円）
  boostCount: number;           // 達成の本数（月）
  boostMonths: number;          // 使わない（2026-12-25 から、その月の本数だけで決める）
  acquirerLapseMonths: number;  // レッスンが無い月が何か月続いたら獲得者を外すか
}

export const DEFAULT_ROLE_SETTINGS: RoleSettings = {
  trainerRate: 45,
  acquirerOnsiteRate: 10,
  acquirerStoreRate: 5,
  coordRate: 5,
  coordBoostOnsiteRate: 10,
  coordBoostStoreRate: 8,
  onlineTrainerRate: 70,
  venueThreshold60: 2000,
  venueThreshold90: 3000,
  boostCount: 100,
  boostMonths: 3,
  acquirerLapseMonths: 3,
};

/** commission_settings の key → RoleSettings の名前 */
const SETTING_KEYS: Record<string, keyof RoleSettings> = {
  trainer_rate: "trainerRate",
  acquirer_onsite_rate: "acquirerOnsiteRate",
  acquirer_store_rate: "acquirerStoreRate",
  coord_rate: "coordRate",
  coord_boost_onsite_rate: "coordBoostOnsiteRate",
  coord_boost_store_rate: "coordBoostStoreRate",
  online_trainer_rate: "onlineTrainerRate",
  venue_threshold_60: "venueThreshold60",
  venue_threshold_90: "venueThreshold90",
  boost_count: "boostCount",
  boost_months: "boostMonths",
  acquirer_lapse_months: "acquirerLapseMonths",
};

/** 表の行から設定を作る（知らない key は無視。無い key は既定値） */
export function settingsFromRows(rows: { key: string; value: number | string }[]): RoleSettings {
  const s: RoleSettings = { ...DEFAULT_ROLE_SETTINGS };
  for (const r of rows) {
    const k = SETTING_KEYS[r.key];
    const v = Number(r.value);
    if (k && Number.isFinite(v)) s[k] = v;
  }
  return s;
}

/** 役割の計算に要るもの（サーバーで DB から作る。lib/commission-roles-data.ts） */
export interface RoleContext {
  settings: RoleSettings;
  /** お客様 id → 獲得者のメンバー id（管理者以外に渡すときは、本人以外を "other" にする） */
  acquirerByCustomer: Record<string, string>;
  /** 調整担当の履歴（startMonth は "YYYY-MM"。memberId が空なら、その月から調整担当なし） */
  coordinators: { customerId: string; memberId: string | null; startMonth: string }[];
  /** メンバー id → 調整担当の報酬を払う条件（本人が担当した回が月◯回以上） */
  coordMinByMember: Record<string, number>;
  /** お客様 id → レッスン・体験を受けた月（"YYYY-MM"） */
  activeMonthsByCustomer: Record<string, string[]>;
  /** "memberId|YYYY-MM" → その月の調整本数（調整担当として付いているお客様の、ほかのトレーナーの回） */
  coordCounts: Record<string, number>;
  /** "memberId|YYYY-MM" → その月に本人が担当トレーナーとして行った回（体験を含む） */
  ownCounts: Record<string, number>;
}

export function emptyRoleContext(settings: RoleSettings = DEFAULT_ROLE_SETTINGS): RoleContext {
  return { settings, acquirerByCustomer: {}, coordinators: [], coordMinByMember: {}, activeMonthsByCustomer: {}, coordCounts: {}, ownCounts: {} };
}

/** 日本時間の月 "YYYY-MM" */
export function jstMonth(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 7);
}

/** この日時の回は新しい計算か（日本時間で 2027-01 以降） */
export function isNewRulesDate(iso?: string | null): boolean {
  if (!iso) return false;
  const m = jstMonth(iso);
  return m !== "" && m >= NEW_RULES_FROM_MONTH;
}

/** "YYYY-MM" の次の月 */
export function nextMonth(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

/** from から to まで（両方含む）の月の並び */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  if (!from || !to || from > to) return out;
  for (let m = from; m <= to; m = nextMonth(m)) out.push(m);
  return out;
}

/** 場所の区分：出張・店舗（レンタルジム・自社店舗を含む）・オンライン */
export type Place = "onsite" | "store" | "online";

/** 場所代（レンタルジム代＋店舗の利用料＋アヴニールの利用料。FCT へのマージンは入れない） */
export function venueFeeOf(l: { rentalGymFee?: number | null; storeFee?: number | null; avenirStoreFee?: number | null }): number {
  return (l.rentalGymFee ?? 0) + (l.storeFee ?? 0) + (l.avenirStoreFee ?? 0);
}

/** レッスンの長さ（分）。終わりの時刻が無ければ 60 */
export function lessonMinutes(l: { scheduledAt: string; endAt?: string | null }): number {
  if (!l.endAt) return 60;
  const d = (new Date(l.endAt).getTime() - new Date(l.scheduledAt).getTime()) / 60000;
  return Number.isFinite(d) && d > 0 ? Math.round(d) : 60;
}

/** 計算のもと（場所代が基準を超えた分を料金から引く。90分のレッスンは基準 3,000円） */
export function computeBase(unitPrice: number, venueFee: number, minutes: number, s: RoleSettings): number {
  const threshold = minutes >= 90 ? s.venueThreshold90 : s.venueThreshold60;
  return Math.max(0, unitPrice - Math.max(0, venueFee - threshold));
}

/** 割合（%）をかけて 1円未満を切り捨てる */
export function pct(base: number, ratePercent: number): number {
  return Math.floor((base * ratePercent) / 100 + 1e-9);
}

/** その月の調整担当（履歴のうち、その月より前で最新のもの）。いなければ null */
export function coordinatorFor(customerId: string, month: string, ctx: Pick<RoleContext, "coordinators">): string | null {
  let best: { memberId: string | null; startMonth: string } | null = null;
  for (const c of ctx.coordinators) {
    if (c.customerId !== customerId || c.startMonth > month) continue;
    if (!best || c.startMonth > best.startMonth) best = c;
  }
  return best?.memberId ?? null;
}

/**
 * その月に獲得者がまだ付いているか。
 * レッスン（体験を含む）が1回も無い月が lapseMonths か月続いたら、その次の月から外れる（2026-12-21 尚樹「月単位で3か月」）。
 * activeMonths：そのお客様がレッスン・体験を受けた月（"YYYY-MM"）。最初に受けた月より前の空白は数えない。
 */
export function acquirerActive(activeMonths: Set<string>, month: string, lapseMonths: number): boolean {
  const sorted = [...activeMonths].filter((m) => m < month).sort();
  if (sorted.length === 0) return true;
  let empty = 0;
  for (const m of monthRange(sorted[0], prevMonth(month))) {
    if (activeMonths.has(m)) empty = 0;
    else if (++empty >= lapseMonths) return false;
  }
  return true;
}

export function prevMonth(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}

/**
 * お客さま担当（コードの名前は coordinator）の「達成後」の月ごとの状態（NEW_RULES_FROM_MONTH から untilMonth まで）。
 * その月の本数が boostCount 以上なら、その月だけ達成後（2026-12-25 尚樹「40本縛りなしで。100本にしよ」→「月100本を超えた月だけ上がる」。
 * 3か月続く・3か月で戻る、の決まりはやめた。boostMonths は使わない）。本数はオンラインの回も数える（同日 尚樹「数える」）。
 */
export function boostStates(counts: Record<string, number>, untilMonth: string, s: RoleSettings): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const m of monthRange(NEW_RULES_FROM_MONTH, untilMonth)) out[m] = (counts[m] ?? 0) >= s.boostCount;
  return out;
}

/** 獲得者・調整担当の割合（%）。オンラインは付けない（未確定のため） */
export function roleRates(place: Place, opts: { hasAcquirer: boolean; boosted: boolean }, s: RoleSettings): { acquirer: number; coordinator: number } {
  if (place === "online") return { acquirer: 0, coordinator: 0 };
  const acquirer = place === "onsite" ? s.acquirerOnsiteRate : s.acquirerStoreRate;
  // 達成後の割合は、獲得者がいないお客様だけ（獲得者がいれば 5% のまま）
  const coordinator = opts.boosted && !opts.hasAcquirer
    ? (place === "onsite" ? s.coordBoostOnsiteRate : s.coordBoostStoreRate)
    : s.coordRate;
  return { acquirer, coordinator };
}

/** 1回の上限（出張 60%・店舗 55%）。オンラインは担当トレーナーの割合 */
export function capRate(place: Place, s: RoleSettings): number {
  if (place === "online") return s.onlineTrainerRate;
  return s.trainerRate + (place === "onsite" ? s.acquirerOnsiteRate : s.acquirerStoreRate) + s.coordRate;
}

/** 集計のもとにする1回（料金を払う回だけ：レッスンは完了・当日キャンセル、体験は完了） */
export interface ActivityRow {
  customerId: string;
  /** 2名の体験の2人目 */
  pairCustomerId?: string | null;
  trainerMemberId?: string | null;
  scheduledAt: string;
  kind: "lesson" | "trial";
}

/** 月ごとの数（受けた月・調整本数・本人の担当回数）を作る */
export function buildRoleAggregates(
  rows: ActivityRow[],
  coordinators: RoleContext["coordinators"],
): Pick<RoleContext, "activeMonthsByCustomer" | "coordCounts" | "ownCounts"> {
  const active: Record<string, Set<string>> = {};
  const coordCounts: Record<string, number> = {};
  const ownCounts: Record<string, number> = {};
  const add = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
  for (const r of rows) {
    const m = jstMonth(r.scheduledAt);
    if (!m) continue;
    for (const c of [r.customerId, r.pairCustomerId]) {
      if (c) (active[c] ??= new Set()).add(m);
    }
    if (r.trainerMemberId) add(ownCounts, `${r.trainerMemberId}|${m}`);
    // 調整本数：体験と、料金をいただいた当日キャンセルの回も数える（2026-12-21 尚樹。契約書の別紙1と同じ）
    if (m >= NEW_RULES_FROM_MONTH) {
      const coord = coordinatorFor(r.customerId, m, { coordinators });
      if (coord && coord !== r.trainerMemberId) add(coordCounts, `${coord}|${m}`);
    }
  }
  const activeMonthsByCustomer: Record<string, string[]> = {};
  for (const [c, set] of Object.entries(active)) activeMonthsByCustomer[c] = [...set].sort();
  return { activeMonthsByCustomer, coordCounts, ownCounts };
}

/** 獲得者・調整担当に払う分（1回ぶん） */
export interface RolePay {
  memberId: string;
  kind: "acquirer" | "coordinator";
  rate: number;
  amount: number;
  /** 調整担当で「達成後」の割合のとき */
  boosted?: boolean;
}

/**
 * 1回のレッスンで、獲得者・調整担当に払う分。
 * base は担当トレーナーと同じ計算のもと（料金 − 場所代の超えた分）。
 * 担当トレーナー本人が獲得者・調整担当でも、役割ごとに払う（資料の第2部）。
 */
export function rolePaysForLesson(
  l: { customerId: string; scheduledAt: string; place: Place; base: number },
  ctx: RoleContext,
): RolePay[] {
  const month = jstMonth(l.scheduledAt);
  if (!month) return [];
  const s = ctx.settings;
  if (month < NEW_RULES_FROM_MONTH) {
    // 1月より前は、EARLY_COORDINATOR_FROM の人の調整担当（通常の割合）だけ
    const early = coordinatorFor(l.customerId, month, ctx);
    const from = early ? EARLY_COORDINATOR_FROM[early] : undefined;
    if (!early || !from || month < from || l.place === "online" || s.coordRate <= 0) return [];
    return [{ memberId: early, kind: "coordinator", rate: s.coordRate, amount: pct(l.base, s.coordRate) }];
  }
  const out: RolePay[] = [];

  const acqId = ctx.acquirerByCustomer[l.customerId];
  const acqActive = !!acqId && acquirerActive(new Set(ctx.activeMonthsByCustomer[l.customerId] ?? []), month, s.acquirerLapseMonths);

  const coordId = coordinatorFor(l.customerId, month, ctx);
  let boosted = false;
  if (coordId) {
    const counts: Record<string, number> = {};
    for (const m of monthRange(NEW_RULES_FROM_MONTH, month)) counts[m] = ctx.coordCounts[`${coordId}|${m}`] ?? 0;
    boosted = boostStates(counts, month, s)[month] === true;
  }
  const rates = roleRates(l.place, { hasAcquirer: acqActive, boosted }, s);
  if (l.place !== "online") rates.acquirer = ACQUIRER_RATE_BY_CUSTOMER[l.customerId] ?? rates.acquirer;

  if (acqActive && acqId && acqId !== "other" && rates.acquirer > 0) {
    out.push({ memberId: acqId, kind: "acquirer", rate: rates.acquirer, amount: pct(l.base, rates.acquirer) });
  }
  if (coordId && rates.coordinator > 0) {
    const min = ctx.coordMinByMember[coordId];
    const own = ctx.ownCounts[`${coordId}|${month}`] ?? 0;
    if (min == null || own >= min) {
      out.push({
        memberId: coordId, kind: "coordinator", rate: rates.coordinator, amount: pct(l.base, rates.coordinator),
        ...(boosted && !acqActive && { boosted: true }),
      });
    }
  }
  return out;
}
