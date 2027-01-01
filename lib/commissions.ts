import type { Customer, CustomerType } from "./customers-types";
import { isFctCustomer } from "./customers-types";
import { fctLessonPay, FCT_DEFAULT_RATE } from "./fct-types";
import type { Lesson } from "./lessons-types";
import { courseToPaymentType, resolveSingleLessonAmount, isFreeLesson, isFreeTrainerPaidLesson } from "./lessons-types";
import type { TrialLesson } from "./trial-lessons-types";
import { trialCourseLabel } from "./trial-lessons-types";
import type { SessionPass } from "./session-passes-types";
import type { HourlyTask, HourlyTaskStatus } from "./hourly-tasks-types";
import { hourlyTaskHours, hourlyTaskAmount } from "./hourly-tasks-types";
import { planSessions, type CustomerPlanRecord } from "./customer-plans-types";
import {
  getLessonFee, TRAINER_RATE, SALES_RATE, contractBonusFor, TRIAL_LESSON_COURSE_NAME,
  ONSITE_TRIAL_COURSE_NAME, ONSITE_TRIAL_PAIR_COURSE_NAME, isOnsiteTrialPrice,
  isEnglishPriceOn, englishOnsiteSinglePrice, onlineSinglePrice, ENGLISH_ONSITE_TRIAL_PRICE, ENGLISH_ONSITE_TRIAL_PAIR_PRICE,
  STORE_PAIR_TRIAL_COURSE_NAME, isStorePairTrialPeriod,
  ONLINE_TRAINER_RATE, ONLINE_TRAINING_PAY, ONLINE_TRAINING_PAY_FROM, NEW_ONLINE_TRAINER_RATE, isOnlineTrainerRateLesson,
  NEW_CUSTOMER_TRAINER_RATE, NEW_CUSTOMER_ONLINE_RATE, isNewTermsCustomer, isAllNewRateDate,
  GLOBAL_LEAD_RATE, GLOBAL_LEAD_MEMBER_ID, GLOBAL_LEAD_OWN_NO_VENUE_RATE, GLOBAL_LEAD_65_CUSTOMER_IDS, GLOBAL_TEAM_TRAINER_IDS,
  GLOBAL_LEAD_BOOST_COUNT, GLOBAL_LEAD_BOOST_ONSITE_RATE, GLOBAL_LEAD_BOOST_STORE_RATE, GLOBAL_LEAD_MIN_OWN, GLOBAL_LEAD_ALLOWANCE, GLOBAL_LEAD_ALLOWANCE_FROM_MONTH,
} from "./commissions-types";
import { isPairTrial } from "./trial-note";
import {
  type RoleContext, type Place, DEFAULT_ROLE_SETTINGS, isNewRulesDate, computeBase, venueFeeOf, lessonMinutes, pct,
  rolePaysForLesson, jstMonth,
  coordinatorFor,
} from "./commission-roles";

// ─── 表示行・集計の型 ────────────────────────────────────
export interface TrainerLessonRow {
  lessonId:     string;
  customerName: string;
  course:       string;
  scheduledAt:  string;
  fee:          number;
  commission:   number;
  /** 歩合率ではなく「1レッスンにつき○円」の固定払いで計算した行 */
  fixedPay?:    boolean;
  /** 2027年1月からの回で、場所代が基準を超えて差し引いたときの計算のもと（円） */
  base?:        number;
}

export interface TrainerEntry {
  memberId:   string;
  memberName: string;
  lessons:    TrainerLessonRow[];
  total:      number;
}

export interface SalesLessonRow {
  lessonId:     string;
  customerName: string;
  customerType: CustomerType;
  course:       string;
  scheduledAt:  string;
  fee:          number;
  commission:   number;
  /**
   * "lead" ＝グローバルチーム統括の5%（12月までは英語のお客さまの回。2027年1月からはグローバルチームの回は全部＋サム本人の英語のお客さまの回。GLOBAL_TEAM_TRAINER_IDS）。
   * "acquirer" ＝獲得者、"coordinator" ＝調整担当（2027年1月からの回）。無ければ営業の10%（法人12%。12月までの回）。
   * "allowance" ＝グローバルチーム統括の月の手当（2027年1月から。GLOBAL_LEAD_ALLOWANCE）。
   */
  kind?:        "lead" | "acquirer" | "coordinator" | "allowance";
  /** 獲得者・調整担当・グローバル手当の割合（%） */
  rate?:        number;
  /** 調整担当で「達成後」の割合のとき */
  boosted?:     boolean;
  /** 場所代が基準を超えて差し引いたときの計算のもと（円） */
  base?:        number;
}

export interface BonusRow {
  trialId:      string;
  customerName: string;
  customerType: CustomerType;
  scheduledAt:  string;
  amount:       number;
}

export interface SalesEntry {
  memberId:    string;
  memberName:  string;
  lessons:     SalesLessonRow[];
  bonuses:     BonusRow[];
  lessonTotal: number;
  bonusTotal:  number;
  total:       number;
}

/** 業務（時給）の表示行 */
export interface HourlyTaskRow {
  taskId:      string;
  title:       string;
  scheduledAt: string;
  hours:       number;
  hourlyRate:  number;
  amount:      number;
  status:      HourlyTaskStatus;
}

export interface HourlyEntry {
  memberId:     string;
  memberName:   string;
  /** 完了した業務（支払い対象） */
  tasks:        HourlyTaskRow[];
  total:        number;
  /** まだ「予定」のままの業務。支払いには含めないが、完了にし忘れに気付けるよう分けて持つ */
  pending:      HourlyTaskRow[];
  pendingTotal: number;
}

/**
 * 単価算出に必要な周辺データ。
 * - 回数券レッスン: 入金額 ÷ 回数
 * - 月プランレッスン: 入金額 ÷ 月回数
 * - 都度レッスン: レッスン個別金額 → 顧客の都度単価 → 固定単価表 の順
 */
export interface CommissionContext {
  customers:     Customer[];
  sessionPasses: SessionPass[];
  customerPlans: CustomerPlanRecord[];
  /** isOwner の担当者は歩合の対象外（売上がまるごと利益に残り、利益＝オーナーの取り分になる） */
  members:       CommissionMember[];
  /**
   * 担当者×顧客の組み合わせごとの支払い条件。未設定の組み合わせは既定50%。
   * fixedAmount があるときは歩合率ではなく「1レッスンにつき○円」を払う。
   */
  trainerRates?: { memberId: string; customerId: string; rate: number; fixedAmount?: number }[];
  /**
   * 統括（サム）本人の、今月の「予定」の本数（月 → 本数。leadPlannedOwnFor で作る）。
   * グローバル手当の「月4本」を、月の途中だけ 完了＋予定 で見るために使う（2027-01-01 サム「1月の Dakin さんの分が変わっていない」＝4本完了するまで5%が画面に出なかった）。
   * 渡すのは画面（歩合管理・ダッシュボード）だけ。支払いの明細・過ぎた月は、完了した本数だけで決まる。
   */
  leadPlannedOwn?: Record<string, number>;
  /** プランマスタ由来のコース名→1回単価。未指定コースは固定単価表にフォールバック */
  lessonFees?:   Record<string, number>;
  /**
   * 段階単価を当てはめた「レッスンID → 単価」。lib/session-tiers.ts の tieredLessonPrices で作る。
   * 請求まとめ先ごとに合算した回数で単価が変わる契約（4回目まで9,200円／5回目から9,000円）に使う。
   * ここに無いレッスンは今までどおり顧客ごとの都度単価。
   */
  tieredPrices?: Record<string, number>;
  /** 回数券標準金額マスタ { 人数: { 回数: 総額 } }。回数券に price 未設定時のフォールバック */
  sessionPassPriceMap?: Record<number, Record<number, number>>;
  /**
   * FCT店舗の歩合率（%）。FCT経由のお客さまの売上を出すのに使う。
   * 渡されないときは既定の45%で計算する。
   */
  fctStores?: { id: string; rate: number }[];
  /**
   * 2027年1月からの報酬の計算に要るもの（獲得者・調整担当・割合などの数字）。lib/commission-roles-data.ts で作る。
   * 無いとき（表をまだ作っていない・渡していない）は、割合は既定の数字で、獲得者・調整担当の分は付かない。
   */
  roles?: RoleContext;
}

/** 歩合の計算に使う担当者の情報 */
export interface CommissionMember {
  id: string;
  name: string;
  isOwner?: boolean;
  /** 研修中の1レッスンの支払額（円）。研修の間（trainingFrom〜trainingUntil）は歩合率をかけずにこの額 */
  trainingPay?: number;
  /** 研修を始めた日（YYYY-MM-DD・日本時間） */
  trainingFrom?: string;
  /** 研修を終えた日（その日を含む）。空なら研修中 */
  trainingUntil?: string;
  /**
   * 新しい条件の対面の歩合率（％。例 45）。2026-12-17〜「これから入る人」だけに入れる。
   * 入っている人は、対面（店舗・出張・体験）はこの率、オンラインは 70%。空の人は今までどおり 50%・80%。
   * 過去の月の額も変わるので、今いる人には入れない（変えるときは始める日を持たせる直しが要る）。
   */
  rate?: number;
}

/** 担当者マスタの行から、歩合の計算に要る分だけを取り出す（画面へ渡すときもこれを使う） */
export function toCommissionMembers(
  members: { id: string; name: string; isOwner?: boolean; trainingPay?: number; trainingFrom?: string; trainingUntil?: string; newTermsRate?: number; rate?: number }[],
): CommissionMember[] {
  return members.map((m) => ({
    id: m.id, name: m.name, isOwner: m.isOwner,
    ...((m.rate ?? m.newTermsRate) != null && { rate: (m.rate ?? m.newTermsRate) as number }),
    ...(m.trainingPay != null && m.trainingFrom
      ? { trainingPay: m.trainingPay, trainingFrom: m.trainingFrom, ...(m.trainingUntil && { trainingUntil: m.trainingUntil }) }
      : {}),
  }));
}

/**
 * 研修中なら、そのレッスンの支払額（円）。研修でなければ null。
 * レッスンの日（日本時間）が 研修を始めた日〜終えた日（どちらも含む。終えた日が空なら今も研修中）なら研修の額。
 * 担当者マスタで「研修中」をオフにすると終えた日が入るので、それより前のレッスンは後から見ても研修の額のまま。
 */
export function trainingPayFor(
  memberId: string, scheduledAt: string | undefined, ctx: Pick<CommissionContext, "members">,
): number | null {
  if (!scheduledAt) return null;
  const m = ctx.members.find((x) => x.id === memberId);
  if (m?.trainingPay == null || !m.trainingFrom) return null;
  const jstDate = new Date(new Date(scheduledAt).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  if (jstDate < m.trainingFrom) return null;
  if (m.trainingUntil && jstDate > m.trainingUntil) return null;
  return Math.max(0, Math.round(m.trainingPay));
}

/**
 * 運営者本人かどうか。
 *
 * オーナーは自分のレッスンの売上をそのまま受け取り、他トレーナーに歩合を払った残りも
 * 受け取る。つまり「利益＝オーナーの取り分」なので、オーナー自身に歩合を払う形にすると
 * 取り分を二重に数えることになる。トレーナー歩合・営業歩合・成約ボーナスのいずれも
 * 対象外として扱い、その分を利益側に残す。
 */
export function isOwnerMember(memberId: string, ctx: Pick<CommissionContext, "members">): boolean {
  return ctx.members.find((m) => m.id === memberId)?.isOwner === true;
}

/** 日本時間の月（"YYYY-MM"）。サーバー（UTC）でも画面（日本時間）でも同じ月になるように日本時間で数える */
export function isoToMonth(iso: string): string {
  return jstMonth(iso);
}

/** 割り算の端数。2027年1月からの回は切り捨て（2026-12-21 尚樹）、それより前は今までどおり四捨五入 */
function divFee(total: number, count: number, at?: string | null): number {
  return isNewRulesDate(at) ? Math.floor(total / count) : Math.round(total / count);
}

/** 1回の場所の区分（オンライン／出張／店舗。レンタルジムは店舗に入れる） */
export function placeOf(l: { deliveryMode?: string | null; course?: string | null; scheduledAt?: string | null }): Place {
  if (isOnlineTrainerRateLesson(l)) return "online";
  return l.deliveryMode === "onsite" ? "onsite" : "store";
}

/** 2027年1月からの回の計算のもと（料金 − 場所代が基準を超えた分）。オンラインは料金そのまま */
export function newRulesBase(
  l: { deliveryMode?: string | null; course?: string | null; scheduledAt: string; endAt?: string | null; rentalGymFee?: number | null; storeFee?: number | null; avenirStoreFee?: number | null },
  unitPrice: number, ctx: Pick<CommissionContext, "roles">,
): number {
  if (placeOf(l) === "online") return unitPrice;
  return computeBase(unitPrice, venueFeeOf(l), lessonMinutes(l), ctx.roles?.settings ?? DEFAULT_ROLE_SETTINGS);
}

/** 1レッスンの単価（売上計上額）を算出する */
export function resolveLessonFee(lesson: Lesson, ctx: CommissionContext): number {
  // 無料レッスン（サービス回）は売上0円。回数券に紐づいていても、金額欄に数字が入っていても0円。
  // いちばん最初に見る。あとの分岐に落ちると標準単価を拾ってしまう。
  if (isFreeLesson(lesson.course)) return 0;

  // FCT経由のお客さま: 売上は「お客さまが払う単価」ではなく「FCTから入る額」。
  // FCTの明細と同じく お客さまの単価の税抜 × 店舗の歩合率 で出す。
  const fctCust = ctx.customers.find((c) => c.id === lesson.customerId);
  if (isFctCustomer(fctCust)) {
    if (lesson.amount != null) return lesson.amount;   // この回だけ違う額を入れたとき
    const rate = ctx.fctStores?.find((f) => f.id === lesson.fctStoreId)?.rate ?? FCT_DEFAULT_RATE;
    return fctLessonPay(fctCust?.singleSessionPrice, rate);
  }

  // 回数券: 入金額 ÷ 回数
  if (lesson.sessionPassId) {
    const pass = ctx.sessionPasses.find((p) => p.id === lesson.sessionPassId);
    if (pass) {
      if (pass.price != null && pass.totalCount > 0) return divFee(pass.price, pass.totalCount, lesson.scheduledAt);
      // price 未設定の場合は人数×回数でマスタから標準単価を算出
      const masterTotal = ctx.sessionPassPriceMap?.[pass.personCount]?.[pass.totalCount];
      if (masterTotal != null && pass.totalCount > 0) return divFee(masterTotal, pass.totalCount, lesson.scheduledAt);
      // それもなければ固定単価表
      return getLessonFee("回数券");
    }
  }

  const course = lesson.course ?? "";

  // 月プラン: 入金額 ÷ 月回数（レッスン日に適用中で同名のプランを照合）
  if (course.startsWith("月")) {
    const date = lesson.scheduledAt.slice(0, 10);
    const plan = ctx.customerPlans.find(
      (p) => p.customerId === lesson.customerId && p.plan === course &&
             p.startedAt <= date && (!p.endedAt || p.endedAt >= date)
    );
    const sessions = planSessions(course);
    if (plan?.price != null && sessions > 0) return divFee(plan.price, sessions, lesson.scheduledAt);
  }

  // 単発(都度・オンライン等): レッスン個別金額 → 段階単価 → 顧客の都度単価
  if (courseToPaymentType(course) === "single") {
    // この回だけ金額を入れてあるときは、それがいちばん強い
    if (lesson.amount != null) return lesson.amount;
    // 段階単価（「まとめて4回目まで9,200円、5回目から9,000円」など）が決まっていればそれ
    const tiered = ctx.tieredPrices?.[lesson.id];
    if (tiered != null) return tiered;
    const cust = ctx.customers.find((c) => c.id === lesson.customerId);
    const amount = resolveSingleLessonAmount(lesson.amount, cust?.singleSessionPrice);
    if (amount != null) return amount;
    // 英語で受ける出張（顧客の「英語の料金を使い始める日」以降）は 11,000円（2026-12-18〜）
    const en = englishOnsiteSinglePrice(cust, lesson);
    if (en != null) return en;
    // オンラインは日本語 5,500円・英語 6,600円（2026-12-18〜。それまでは都度の 9,900円で計算されていた）
    const on = onlineSinglePrice(cust, lesson);
    if (on != null) return on;
  }

  // フォールバック: プランマスタの標準単価 → 従来の固定単価表（旧コース名の互換用）
  return ctx.lessonFees?.[course] ?? getLessonFee(course);
}

/** 新しい条件のトレーナーか（担当者マスタに対面の歩合率が入っている人。2026-12-17〜） */
function memberNewRate(memberId: string, ctx: Pick<CommissionContext, "members">): number | null {
  const m = ctx.members.find((x) => x.id === memberId);
  return m?.rate != null && Number.isFinite(m.rate) ? m.rate : null;
}

/** 2026-12-19 以降に登録したお客さまか（そのお客さまのレッスン・体験は 45%・オンライン 70%） */
function isNewCustomer(customerId: string | null | undefined, ctx: Pick<CommissionContext, "customers">): boolean {
  if (!customerId) return false;
  return isNewTermsCustomer(ctx.customers.find((c) => c.id === customerId));
}

/** オンラインの歩合率。新しい条件の人・新しいお客さまは 70%、ほかは 80% */
function onlineRateFor(memberId: string, ctx: Pick<CommissionContext, "members" | "customers" | "roles">, customerId?: string | null, at?: string | null): number {
  if (memberNewRate(memberId, ctx) != null) return NEW_ONLINE_TRAINER_RATE;
  if (isAllNewRateDate(at)) return (ctx.roles?.settings.onlineTrainerRate ?? NEW_CUSTOMER_ONLINE_RATE * 100) / 100;
  return isNewCustomer(customerId, ctx) ? NEW_CUSTOMER_ONLINE_RATE : ONLINE_TRAINER_RATE;
}

/**
 * 統括（サム）が自分で担当した、場所代のかからない回か（2027年1月から 60%＋統括の5%。Dakin さんの回だけ）。
 * ご自宅・出張など：店舗・レンタルジム・オンラインではなく、場所代（店舗・レンタルジム・FCT・アヴニール）も0円。
 * FCT 経由のお客さま・組み合わせの決まり（率・固定額）がある回・研修中は対象外。
 */
export function isLeadOwnNoVenueLesson(memberId: string, lesson: Lesson, ctx: CommissionContext): boolean {
  if (memberId !== GLOBAL_LEAD_MEMBER_ID || !isNewRulesDate(lesson.scheduledAt)) return false;
  if (!GLOBAL_LEAD_65_CUSTOMER_IDS.includes(lesson.customerId)) return false; // Dakin さんだけ（2026-12-23）
  if (isOnlineTrainerRateLesson(lesson) || isFreeTrainerPaidLesson(lesson.course)) return false;
  if (lesson.storeId || lesson.rentalGymId) return false;
  if ((lesson.rentalGymFee ?? 0) > 0 || (lesson.storeFee ?? 0) > 0 || (lesson.fctStoreFee ?? 0) > 0 || (lesson.avenirStoreFee ?? 0) > 0) return false;
  const c = ctx.customers.find((x) => x.id === lesson.customerId);
  if (c && isFctCustomer(c)) return false;
  if (ctx.trainerRates?.some((x) => x.memberId === memberId && x.customerId === lesson.customerId)) return false;
  if (trainingPayFor(memberId, lesson.scheduledAt, ctx) != null) return false;
  return true;
}

/** 通常レッスン1回の歩合率（表示用）。オンライン（2026-12-09〜）は 80%（新しい条件の人は 70%）、それ以外は resolveTrainerRate。 */
export function resolveLessonTrainerRate(memberId: string, lesson: Lesson, ctx: CommissionContext): number {
  if (isLeadOwnNoVenueLesson(memberId, lesson, ctx)) return GLOBAL_LEAD_OWN_NO_VENUE_RATE;
  return isOnlineTrainerRateLesson(lesson) ? onlineRateFor(memberId, ctx, lesson.customerId, lesson.scheduledAt) : resolveTrainerRate(memberId, lesson.customerId, ctx, lesson.scheduledAt);
}

/**
 * 担当者×顧客の組み合わせ歩合率（0〜1の割合）。
 * 組み合わせの決まりが無ければ、新しい条件の人はその人の率（例 45%）、2027-01-01 以降のレッスンと 2026-12-19 以降に登録したお客さまは 45%、ほかは既定 TRAINER_RATE(50%)。
 */
export function resolveTrainerRate(memberId: string, customerId: string, ctx: CommissionContext, at?: string | null): number {
  const r = ctx.trainerRates?.find((x) => x.memberId === memberId && x.customerId === customerId);
  if (r != null) return r.rate / 100;
  const own = memberNewRate(memberId, ctx);
  if (own != null) return own / 100;
  // 2027-01-01 以降のレッスンは、だれでも 45%（割合は commission_settings で変えられる）
  if (isAllNewRateDate(at)) return (ctx.roles?.settings.trainerRate ?? NEW_CUSTOMER_TRAINER_RATE * 100) / 100;
  return isNewCustomer(customerId, ctx) ? NEW_CUSTOMER_TRAINER_RATE : TRAINER_RATE;
}

/**
 * 1レッスンぶんのトレーナーへの支払額。
 *
 * 「1レッスンにつき○円」の固定額が設定されていればそれを払う。
 * 請求額と切り離して払う契約（こちらの請求額をトレーナーに知らせない形）で使う。
 * 設定が無ければ従来どおり 単価 × 歩合率。
 * scheduledAt（レッスンの日時）を渡すと、研修中のトレーナーは研修の額（trainingPayFor）になる。
 */
export function resolveTrainerPay(
  memberId: string, customerId: string, fee: number, ctx: CommissionContext,
  scheduledAt?: string,
): { amount: number; fixed: boolean } {
  // 研修中のトレーナーは、お客さまごとの決まりより先に研修の額（1回○円）
  const training = trainingPayFor(memberId, scheduledAt, ctx);
  if (training != null) return { amount: training, fixed: true };
  const r = ctx.trainerRates?.find((x) => x.memberId === memberId && x.customerId === customerId);
  if (r?.fixedAmount != null) return { amount: Math.round(r.fixedAmount), fixed: true };
  const rate = resolveTrainerRate(memberId, customerId, ctx, scheduledAt);
  // 2027年1月からの回は切り捨て（fee には場所代を引いた計算のもとを渡す）
  return { amount: isNewRulesDate(scheduledAt) ? pct(fee, rate * 100) : Math.round(fee * rate), fixed: false };
}

/**
 * 通常レッスン1回ぶんのトレーナーへの支払額。
 * 「無料（トレーナーに支払う）」の回は、売上は0円のまま、金額欄に入れた額をそのまま払う（歩合率はかけない）。
 * それ以外は今までどおり 単価 × 歩合率（または固定額）。
 */
export function resolveLessonTrainerPay(
  memberId: string, lesson: Lesson, ctx: CommissionContext,
): { amount: number; fixed: boolean } {
  if (isFreeTrainerPaidLesson(lesson.course)) {
    return { amount: Math.max(0, Math.round(lesson.amount ?? 0)), fixed: true };
  }
  // オンラインは 80%（研修中の額・固定額が決まっていればそちらが先）
  if (isOnlineTrainerRateLesson(lesson)) {
    const training = trainingPayFor(memberId, lesson.scheduledAt, ctx);
    if (training != null) {
      // 研修中のオンラインは 2,000円（2026-12-17 から。それより前は研修の額のまま）
      const t = lesson.scheduledAt ? new Date(lesson.scheduledAt).getTime() : NaN;
      const onlineTraining = Number.isFinite(t) && t >= new Date(ONLINE_TRAINING_PAY_FROM).getTime();
      return { amount: onlineTraining ? ONLINE_TRAINING_PAY : training, fixed: true };
    }
    const r = ctx.trainerRates?.find((x) => x.memberId === memberId && x.customerId === lesson.customerId);
    if (r?.fixedAmount != null) return { amount: Math.round(r.fixedAmount), fixed: true };
    const fee = resolveLessonFee(lesson, ctx);
    const rate = onlineRateFor(memberId, ctx, lesson.customerId, lesson.scheduledAt);
    return { amount: isNewRulesDate(lesson.scheduledAt) ? pct(fee, rate * 100) : Math.round(fee * rate), fixed: false };
  }
  // 2027年1月からの回は、料金から場所代が基準を超えた分を引いてから割合をかける
  const fee = resolveLessonFee(lesson, ctx);
  // 統括（サム）が自分で担当した、場所代のかからない回は 60%（交通費込み。統括の5%は別に付く。2026-12-25 尚樹）
  if (isLeadOwnNoVenueLesson(memberId, lesson, ctx)) return { amount: pct(fee, GLOBAL_LEAD_OWN_NO_VENUE_RATE * 100), fixed: false };
  const payFee = isNewRulesDate(lesson.scheduledAt) ? newRulesBase(lesson, fee, ctx) : fee;
  return resolveTrainerPay(memberId, lesson.customerId, payFee, ctx, lesson.scheduledAt);
}

/** 体験レッスン1件あたりの標準単価（プランマスタの「体験レッスン」行を優先、無ければ固定単価表） */
export function resolveTrialLessonFee(ctx: Pick<CommissionContext, "lessonFees">): number {
  return ctx.lessonFees?.[TRIAL_LESSON_COURSE_NAME] ?? getLessonFee(TRIAL_LESSON_COURSE_NAME);
}

/**
 * 出張の体験1件あたりの単価。1名は 9,900円、2名は 13,500円（2名合計）。
 * プランマスタに「出張体験レッスン」「出張体験レッスン2名」の行があれば、そちらの金額が優先される。
 */
export function resolveOnsiteTrialFee(ctx: Pick<CommissionContext, "lessonFees">, pair = false): number {
  const name = pair ? ONSITE_TRIAL_PAIR_COURSE_NAME : ONSITE_TRIAL_COURSE_NAME;
  return ctx.lessonFees?.[name] ?? getLessonFee(name);
}

/**
 * 店舗の体験・2名（ペア）1件あたりの単価。9,900円（2名合計）。
 * プランマスタに「体験レッスン2名」の行があれば、そちらの金額が優先される。
 */
export function resolveStorePairTrialFee(ctx: Pick<CommissionContext, "lessonFees">): number {
  return ctx.lessonFees?.[STORE_PAIR_TRIAL_COURSE_NAME] ?? getLessonFee(STORE_PAIR_TRIAL_COURSE_NAME);
}

/**
 * 体験レッスン1件の計上額。
 * この回だけの金額(amount) → 料金区分(course)の単価 → 体験レッスンの標準単価、の順に見る。
 * course 未設定は「体験レッスン」で、店舗・オンラインは 6,600円。
 * 実施形態が「出張」の体験は 9,900円（2026-11-18 以降に登録した分。isOnsiteTrialPrice）。
 * そのうち2名（備考の「利用人数: 2名」か「一緒に受ける方」あり。isPairTrial）は 13,500円（2名合計）。
 * 店舗の体験で備考に「利用人数: 2名」とあるものは 9,900円（2名合計。2026-11-01 以降に実施する分。isStorePairTrialPeriod）。
 */
export function resolveTrialFee(
  trial: Pick<TrialLesson, "course" | "amount"> & Partial<Pick<TrialLesson, "deliveryMode" | "createdAt" | "note" | "scheduledAt" | "customerId" | "pairCustomerId">>,
  ctx: Pick<CommissionContext, "lessonFees"> & Partial<Pick<CommissionContext, "customers">>,
): number {
  if (trial.amount != null) return trial.amount;
  const course = trial.course;
  if (course && course !== TRIAL_LESSON_COURSE_NAME) {
    return ctx.lessonFees?.[course] ?? getLessonFee(course);
  }
  if (isOnsiteTrialPrice(trial)) {
    // 英語で受ける出張の体験は 1名 11,000円・2名 15,000円（顧客の「英語の料金を使い始める日」以降。2026-12-18〜）
    const cust = trial.customerId ? ctx.customers?.find((c) => c.id === trial.customerId) : undefined;
    if (isEnglishPriceOn(cust, trial.scheduledAt)) {
      return isPairTrial(trial) ? ENGLISH_ONSITE_TRIAL_PAIR_PRICE : ENGLISH_ONSITE_TRIAL_PRICE;
    }
    return resolveOnsiteTrialFee(ctx, isPairTrial(trial));
  }
  if (isStorePairTrialPeriod(trial) && isPairTrial(trial)) return resolveStorePairTrialFee(ctx);
  return resolveTrialLessonFee(ctx);
}

/**
 * 選択月のトレーナー歩合集計。
 * - lessons: 完了した通常レッスン
 * - trialLessons: 完了した体験レッスン（担当トレーナーへの歩合対象。成約有無は問わない）
 */
export function buildTrainerEntries(
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  month: string,
  ctx: CommissionContext,
): TrainerEntry[] {
  // オーナーのレッスンは歩合を払わない（売上はそのまま利益に残す）
  const filtered = lessons.filter((l) =>
    isoToMonth(l.scheduledAt) === month && l.trainerMemberId && !isOwnerMember(l.trainerMemberId, ctx));
  const filteredTrials = trialLessons.filter((t) =>
    isoToMonth(t.scheduledAt) === month && t.trainerMemberId && !isOwnerMember(t.trainerMemberId, ctx));
  const map = new Map<string, TrainerEntry>();

  for (const l of filtered) {
    const tid  = l.trainerMemberId!;
    // 歩合はレッスン料金そのものを対象とする(レンタルジム代は控除しない／利益計算側で差し引く)
    const fee  = resolveLessonFee(l, ctx);
    const pay  = resolveLessonTrainerPay(tid, l, ctx);
    const base = isNewRulesDate(l.scheduledAt) ? newRulesBase(l, fee, ctx) : fee;

    if (!map.has(tid)) {
      map.set(tid, { memberId: tid, memberName: l.trainerMemberName ?? tid, lessons: [], total: 0 });
    }
    const entry = map.get(tid)!;
    entry.lessons.push({
      lessonId: l.id, customerName: l.customerName,
      course: l.course ?? "", scheduledAt: l.scheduledAt,
      fee, commission: pay.amount, fixedPay: pay.fixed, ...(base !== fee && { base }),
    });
    entry.total += pay.amount;
  }

  for (const tl of filteredTrials) {
    const tid  = tl.trainerMemberId!;
    const fee  = resolveTrialFee(tl, ctx);
    // 2027年1月からの体験も、場所代が基準を超えた分を引く（体験は60分として基準 2,000円）
    const base = isNewRulesDate(tl.scheduledAt) ? newRulesBase({ ...tl, endAt: null }, fee, ctx) : fee;
    const pay  = resolveTrainerPay(tid, tl.customerId, base, ctx, tl.scheduledAt);

    if (!map.has(tid)) {
      map.set(tid, { memberId: tid, memberName: tl.trainerMemberName ?? tid, lessons: [], total: 0 });
    }
    const entry = map.get(tid)!;
    entry.lessons.push({
      lessonId: `trial-${tl.id}`, customerName: tl.customerName,
      course: trialCourseLabel(tl.course), scheduledAt: tl.scheduledAt,
      fee, commission: pay.amount, fixedPay: pay.fixed, ...(base !== fee && { base }),
    });
    entry.total += pay.amount;
  }

  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

/** グローバル手当の、その月の状態（GLOBAL_LEAD_BOOST_COUNT・GLOBAL_LEAD_MIN_OWN） */
export function globalLeadMonth(lessons: Lesson[], completedTrials: TrialLesson[], month: string, plannedOwn = 0): { total: number; own: number; boosted: boolean; minMet: boolean } {
  let total = 0, own = 0;
  for (const r of [...lessons, ...completedTrials]) {
    if (isoToMonth(r.scheduledAt) !== month || !r.trainerMemberId) continue;
    const isLead = r.trainerMemberId === GLOBAL_LEAD_MEMBER_ID;
    if (isLead) own++;
    if (isLead || GLOBAL_TEAM_TRAINER_IDS.includes(r.trainerMemberId)) total++;
  }
  return { total, own, boosted: total >= GLOBAL_LEAD_BOOST_COUNT, minMet: own + plannedOwn >= GLOBAL_LEAD_MIN_OWN };
}

/** 統括本人の「今月の予定」の本数（日本時間の今月だけ。過ぎた月・先の月は入れない） */
export function leadPlannedOwnFor(lessons: Pick<Lesson, "trainerMemberId" | "status" | "scheduledAt">[], trials: Pick<TrialLesson, "trainerMemberId" | "status" | "scheduledAt">[], now: Date): Record<string, number> {
  const month = isoToMonth(now.toISOString());
  const n = [...lessons, ...trials].filter((l) =>
    l.trainerMemberId === GLOBAL_LEAD_MEMBER_ID && l.status === "scheduled" && isoToMonth(l.scheduledAt) === month).length;
  return n > 0 ? { [month]: n } : {};
}

/** グローバル手当の割合。left ＝料金から場所代とほかの人の報酬を引いた残り（上げてマイナスになる回は5%のまま） */
function globalLeadRate(l: { customerId: string; place: Place; base: number; left: number }, boosted: boolean): number {
  if (!boosted || l.place === "online" || GLOBAL_LEAD_65_CUSTOMER_IDS.includes(l.customerId)) return GLOBAL_LEAD_RATE;
  const up = l.place === "onsite" ? GLOBAL_LEAD_BOOST_ONSITE_RATE : GLOBAL_LEAD_BOOST_STORE_RATE;
  return l.left - pct(l.base, up * 100) < 0 ? GLOBAL_LEAD_RATE : up;
}

function resolveLessonTrainerPayOrZero(l: Lesson, ctx: CommissionContext): number {
  return l.trainerMemberId && !isOwnerMember(l.trainerMemberId, ctx) ? resolveLessonTrainerPay(l.trainerMemberId, l, ctx).amount : 0;
}

/**
 * 選択月の営業歩合集計。
 * - lessons: 完了レッスン
 * - trialLessons: 成約済み体験レッスン（営業担当のフォールバック・成約ボーナスの算出元）
 * 営業担当は「顧客の担当営業(sales_member_id)」を優先し、無ければ最初の成約体験レッスンの営業担当を使う。
 */
export function buildSalesEntries(
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  month: string,
  ctx: CommissionContext,
  /** 完了した体験レッスン（成約の有無を問わない）。統括の5%を体験にも付けるために使う（2026-12-24 尚樹「体験レッスンも 5% つける」） */
  completedTrials: TrialLesson[] = [],
): SalesEntry[] {
  const customerTypeMap: Record<string, CustomerType> = {};
  for (const c of ctx.customers) customerTypeMap[c.id] = c.customerType;

  const memberName = new Map(ctx.members.map((m) => [m.id, m.name]));

  // FCT経由のお客さまは自社の営業が付いていないので、営業歩合も成約ボーナスも発生しない
  const fctCustomerIds = new Set(ctx.customers.filter(isFctCustomer).map((c) => c.id));

  // 顧客ID → 営業担当
  const salesByCustomer: Record<string, { memberId: string; memberName: string }> = {};
  // ① 顧客マスタの担当営業を優先
  for (const c of ctx.customers) {
    if (c.salesMemberId && !fctCustomerIds.has(c.id)) {
      salesByCustomer[c.id] = { memberId: c.salesMemberId, memberName: memberName.get(c.salesMemberId) ?? c.salesMemberId };
    }
  }
  // ② 未設定の顧客は最初の成約体験レッスンの営業担当でフォールバック（営業未割当の体験は除く）
  for (const tl of trialLessons) {
    if (fctCustomerIds.has(tl.customerId)) continue;
    if (tl.salesMemberId && !salesByCustomer[tl.customerId]) {
      salesByCustomer[tl.customerId] = { memberId: tl.salesMemberId, memberName: tl.salesMemberName };
    }
    // 2名で受けた体験の2人目も、同じ営業担当（2026-11-23。顧客マスタの担当営業が入っていればそちらが先）
    if (tl.pairCustomerId && tl.salesMemberId && !salesByCustomer[tl.pairCustomerId] && !fctCustomerIds.has(tl.pairCustomerId)) {
      salesByCustomer[tl.pairCustomerId] = { memberId: tl.salesMemberId, memberName: tl.salesMemberName };
    }
  }

  const map = new Map<string, SalesEntry>();
  const ensureEntry = (memberId: string, name: string) => {
    if (!map.has(memberId)) {
      map.set(memberId, {
        memberId, memberName: name,
        lessons: [], bonuses: [],
        lessonTotal: 0, bonusTotal: 0, total: 0,
      });
    }
    return map.get(memberId)!;
  };

  // レッスン歩合（12月までの回。2027年1月からの回は、下の獲得者・調整担当に置きかえ。2026-12-21 尚樹）
  for (const l of lessons.filter((l) => isoToMonth(l.scheduledAt) === month)) {
    if (isNewRulesDate(l.scheduledAt)) continue;
    const sales = salesByCustomer[l.customerId];
    if (!sales) continue;
    if (isOwnerMember(sales.memberId, ctx)) continue; // オーナーには歩合を払わない

    const cType = customerTypeMap[l.customerId] ?? "individual";
    // 歩合はレッスン料金そのものを対象とする（レンタルジム代は控除しない／利益計算側で差し引く）
    const fee   = resolveLessonFee(l, ctx);
    const comm  = Math.round(fee * SALES_RATE[cType]);

    const entry = ensureEntry(sales.memberId, sales.memberName);
    entry.lessons.push({
      lessonId: l.id, customerName: l.customerName, customerType: cType,
      course: l.course ?? "", scheduledAt: l.scheduledAt, fee, commission: comm,
    });
    entry.lessonTotal += comm;
    entry.total       += comm;
  }

  // グローバルチーム統括の手当：英語のお客さまの通常レッスン料の5%（2027-01-01 から。だれが教えても付く）
  const leadId = GLOBAL_LEAD_MEMBER_ID;
  if (leadId && !isOwnerMember(leadId, ctx) && ctx.members.some((m) => m.id === leadId)) {
    const englishIds = new Set(ctx.customers.filter((c) => c.englishPriceFrom && !isFctCustomer(c)).map((c) => c.id));
    const leadMonth = globalLeadMonth(lessons, completedTrials, month, ctx.leadPlannedOwn?.[month] ?? 0);
    for (const l of lessons.filter((l) => isoToMonth(l.scheduledAt) === month)) {
      const fee = resolveLessonFee(l, ctx);
      let comm: number;
      let rate = GLOBAL_LEAD_RATE;
      if (isNewRulesDate(l.scheduledAt)) {
        // 2027年1月から：グローバルチームの回は全部、統括（サム）本人の回は英語のお客さまの回。ほかのトレーナーの回には付けない（2026-12-30 尚樹「グローバルチームの回だけにして」）
        const fctCustomer = ctx.customers.some((c) => c.id === l.customerId && isFctCustomer(c));
        const byTeam = !!l.trainerMemberId && GLOBAL_TEAM_TRAINER_IDS.includes(l.trainerMemberId);
        const ownEnglish = l.trainerMemberId === leadId && englishIds.has(l.customerId);
        if (fctCustomer || !(byTeam || ownEnglish)) continue;
        if (ctx.roles && coordinatorFor(l.customerId, month, ctx.roles) === leadId) continue; // 調整担当の5%と二重にしない
        if (!leadMonth.minMet) continue; // 統括本人が月4本に届かない月は払わない
        const base = newRulesBase(l, fee, ctx);
        const others = resolveLessonTrainerPayOrZero(l, ctx)
          + (ctx.roles ? rolePaysForLesson({ customerId: l.customerId, scheduledAt: l.scheduledAt, place: placeOf(l), base }, ctx.roles)
            .filter((r) => !isOwnerMember(r.memberId, ctx)).reduce((s, r) => s + r.amount, 0) : 0);
        rate = globalLeadRate({ customerId: l.customerId, place: placeOf(l), base, left: fee - venueFeeOf(l) - others }, leadMonth.boosted);
        comm = pct(base, rate * 100);
      } else {
        if (!englishIds.has(l.customerId) || !isAllNewRateDate(l.scheduledAt)) continue;
        comm = Math.round(fee * GLOBAL_LEAD_RATE);
      }
      if (comm <= 0) continue;
      const entry = ensureEntry(leadId, memberName.get(leadId) ?? leadId);
      entry.lessons.push({
        lessonId: `lead-${l.id}`, customerName: l.customerName, customerType: customerTypeMap[l.customerId] ?? "individual",
        course: l.course ?? "", scheduledAt: l.scheduledAt, fee, commission: comm, kind: "lead", rate: Math.round(rate * 100),
      });
      entry.lessonTotal += comm;
      entry.total       += comm;
    }
  }

  // 統括の5%は体験レッスンにも付ける（2027年1月から。決まりは通常レッスンと同じ。2026-12-24 尚樹「体験レッスンも 5% つける」）
  if (leadId && !isOwnerMember(leadId, ctx) && ctx.members.some((m) => m.id === leadId)) {
    const englishIds = new Set(ctx.customers.filter((c) => c.englishPriceFrom && !isFctCustomer(c)).map((c) => c.id));
    for (const tl of completedTrials.filter((t) => isoToMonth(t.scheduledAt) === month && isNewRulesDate(t.scheduledAt))) {
      if (fctCustomerIds.has(tl.customerId)) continue;
      const byTeam = !!tl.trainerMemberId && GLOBAL_TEAM_TRAINER_IDS.includes(tl.trainerMemberId);
      const ownEnglish = tl.trainerMemberId === leadId && englishIds.has(tl.customerId);
      if (!(byTeam || ownEnglish)) continue;
      if (ctx.roles && coordinatorFor(tl.customerId, month, ctx.roles) === leadId) continue;
      const leadMonth = globalLeadMonth(lessons, completedTrials, month, ctx.leadPlannedOwn?.[month] ?? 0);
      if (!leadMonth.minMet) continue;
      const fee = resolveTrialFee(tl, ctx);
      const base = newRulesBase({ ...tl, endAt: null }, fee, ctx);
      const trainerPay = tl.trainerMemberId && !isOwnerMember(tl.trainerMemberId, ctx)
        ? resolveTrainerPay(tl.trainerMemberId, tl.customerId, base, ctx, tl.scheduledAt).amount : 0;
      const rate = globalLeadRate({ customerId: tl.customerId, place: placeOf(tl), base, left: fee - venueFeeOf(tl) - trainerPay }, leadMonth.boosted);
      const comm = pct(base, rate * 100);
      if (comm <= 0) continue;
      const entry = ensureEntry(leadId, memberName.get(leadId) ?? leadId);
      entry.lessons.push({
        lessonId: `lead-trial-${tl.id}`, customerName: tl.customerName, customerType: customerTypeMap[tl.customerId] ?? "individual",
        course: trialCourseLabel(tl.course), scheduledAt: tl.scheduledAt, fee, commission: comm, kind: "lead", rate: Math.round(rate * 100),
      });
      entry.lessonTotal += comm;
      entry.total       += comm;
    }
  }

  // 調整担当の5%を12月から付ける人（EARLY_COORDINATOR_FROM。2026-12-22 尚樹）。
  // その人がこのお客さまの営業担当で、12月の営業歩合（10%）が付く回には付けない（二重に払わないため）。
  if (ctx.roles) {
    for (const l of lessons.filter((l) => isoToMonth(l.scheduledAt) === month && !isNewRulesDate(l.scheduledAt))) {
      const fee = resolveLessonFee(l, ctx);
      for (const r of rolePaysForLesson({ customerId: l.customerId, scheduledAt: l.scheduledAt, place: placeOf(l), base: fee }, ctx.roles)) {
        if (r.amount <= 0 || isOwnerMember(r.memberId, ctx)) continue;
        if (salesByCustomer[l.customerId]?.memberId === r.memberId) continue;
        const entry = ensureEntry(r.memberId, memberName.get(r.memberId) ?? r.memberId);
        entry.lessons.push({
          lessonId: `${r.kind}-${l.id}`, customerName: l.customerName, customerType: customerTypeMap[l.customerId] ?? "individual",
          course: l.course ?? "", scheduledAt: l.scheduledAt, fee, commission: r.amount, kind: r.kind, rate: r.rate,
        });
        entry.lessonTotal += r.amount;
        entry.total       += r.amount;
      }
    }
  }

  // 獲得者・調整担当（2027年1月からの回。当日キャンセルで料金をいただいた回も同じく付く）
  if (ctx.roles) {
    for (const l of lessons.filter((l) => isoToMonth(l.scheduledAt) === month && isNewRulesDate(l.scheduledAt))) {
      const fee = resolveLessonFee(l, ctx);
      const base = newRulesBase(l, fee, ctx);
      for (const r of rolePaysForLesson({ customerId: l.customerId, scheduledAt: l.scheduledAt, place: placeOf(l), base }, ctx.roles)) {
        if (r.amount <= 0 || isOwnerMember(r.memberId, ctx)) continue;
        const entry = ensureEntry(r.memberId, memberName.get(r.memberId) ?? r.memberId);
        entry.lessons.push({
          lessonId: `${r.kind}-${l.id}`, customerName: l.customerName, customerType: customerTypeMap[l.customerId] ?? "individual",
          course: l.course ?? "", scheduledAt: l.scheduledAt, fee, commission: r.amount,
          kind: r.kind, rate: r.rate, ...(r.boosted && { boosted: true }), ...(base !== fee && { base }),
        });
        entry.lessonTotal += r.amount;
        entry.total       += r.amount;
      }
    }
  }

  // グローバルチーム統括の月の手当（2027年1月から。面接・英語チームのとりまとめを含む。2026-12-23 尚樹）
  if (month >= GLOBAL_LEAD_ALLOWANCE_FROM_MONTH && GLOBAL_LEAD_ALLOWANCE > 0
    && ctx.members.some((m) => m.id === GLOBAL_LEAD_MEMBER_ID) && !isOwnerMember(GLOBAL_LEAD_MEMBER_ID, ctx)) {
    const entry = ensureEntry(GLOBAL_LEAD_MEMBER_ID, memberName.get(GLOBAL_LEAD_MEMBER_ID) ?? GLOBAL_LEAD_MEMBER_ID);
    entry.lessons.push({
      lessonId: `allowance-${month}`, customerName: "—", customerType: "individual",
      course: "グローバルチーム統括の手当", scheduledAt: `${month}-01T00:00:00.000Z`, fee: 0, commission: GLOBAL_LEAD_ALLOWANCE, kind: "allowance",
    });
    entry.lessonTotal += GLOBAL_LEAD_ALLOWANCE;
    entry.total       += GLOBAL_LEAD_ALLOWANCE;
  }

  // 成約ボーナス（成約日が選択月のもの）
  for (const tl of trialLessons.filter((tl) => isoToMonth(tl.scheduledAt) === month)) {
    if (!tl.salesMemberId) continue; // 営業未割当の体験はボーナス対象外
    if (fctCustomerIds.has(tl.customerId)) continue; // FCT経由のお客さまは成約ボーナスなし
    if (isOwnerMember(tl.salesMemberId, ctx)) continue; // オーナーにはボーナスを払わない
    const cType = customerTypeMap[tl.customerId] ?? "individual";
    const bonus = contractBonusFor(cType, tl.scheduledAt); // 2026-11-19 以降の体験は 0（成約ボーナスは11/18の体験まで）
    if (bonus <= 0) continue;

    const entry = ensureEntry(tl.salesMemberId, tl.salesMemberName);
    entry.bonuses.push({
      trialId: tl.id, customerName: tl.customerName, customerType: cType,
      scheduledAt: tl.scheduledAt, amount: bonus,
    });
    entry.bonusTotal += bonus;
    entry.total      += bonus;
  }

  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

/**
 * 選択月の業務（時給）を担当者ごとにまとめる。
 *
 * 支払い対象は「完了」のみ。「予定」のままのものは pending に分けて返し、
 * 完了にし忘れたまま給与計算に進むのを画面側で気付けるようにする。
 * 「キャンセル」は集計に含めない。
 */
export function buildHourlyEntries(hourlyTasks: HourlyTask[], month: string): HourlyEntry[] {
  const map = new Map<string, HourlyEntry>();
  const ensureEntry = (memberId: string, memberName?: string): HourlyEntry => {
    if (!map.has(memberId)) {
      map.set(memberId, {
        memberId, memberName: memberName ?? memberId,
        tasks: [], total: 0, pending: [], pendingTotal: 0,
      });
    }
    return map.get(memberId)!;
  };

  for (const t of hourlyTasks) {
    if (isoToMonth(t.scheduledAt) !== month) continue;
    if (t.status === "cancelled") continue;

    const entry = ensureEntry(t.memberId, t.memberName);
    const row: HourlyTaskRow = {
      taskId: t.id, title: t.title, scheduledAt: t.scheduledAt,
      hours: Math.round(hourlyTaskHours(t) * 10) / 10,
      hourlyRate: t.hourlyRate, amount: hourlyTaskAmount(t), status: t.status,
    };

    if (t.status === "completed") {
      entry.tasks.push(row);
      entry.total += row.amount;
    } else {
      entry.pending.push(row);
      entry.pendingTotal += row.amount;
    }
  }

  for (const e of map.values()) {
    e.tasks.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    e.pending.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }

  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}
