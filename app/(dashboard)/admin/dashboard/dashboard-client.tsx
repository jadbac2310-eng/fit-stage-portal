"use client";

import type { RoleContext } from "@/lib/commission-roles";
import { useMemo, useState } from "react";
import {
  ResponsiveContainer, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, Line, ComposedChart,
} from "recharts";
import { TrendingUp, Users, Briefcase, Wallet, UserPlus, Award, Building2, Clock, Receipt, CreditCard, Calendar, ChevronRight, ChevronDown, X, Hammer } from "lucide-react";
import type { Customer } from "@/lib/customers-types";
import type { Lesson } from "@/lib/lessons-types";
import type { TrialLesson } from "@/lib/trial-lessons-types";
import type { SessionPass } from "@/lib/session-passes-types";
import type { CustomerPlanRecord } from "@/lib/customer-plans-types";
import {
  buildTrainerEntries, buildSalesEntries, buildHourlyEntries, resolveLessonFee, resolveTrialFee, isoToMonth,
  type CommissionContext, type TrainerEntry, type SalesEntry, type HourlyEntry,
} from "@/lib/commissions";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import type { HourlyTask } from "@/lib/hourly-tasks-types";
import { expenseTotal, expensesInMonth, type Expense } from "@/lib/expenses-types";
import { sideJobTotals, sideJobsInMonth, sideJobPayments, type SideJob } from "@/lib/side-jobs-types";
import { feeTotal, feePayments, type FeeablePayment } from "@/lib/payment-fees";
import { withinDay, upTo, prevMonthOf } from "@/lib/month-compare";
import { Delta } from "@/components/ui/delta";
import { trialCourseLabel } from "@/lib/trial-lessons-types";
import { cn } from "@/lib/cn";
import { FCT_DEFAULT_RATE } from "@/lib/fct-types";
import { enrollmentFeeOf } from "@/lib/enrollment-fee";
import { PageTitle, tabsWrap, tabButton } from "@/components/ui/page-title";
import { joinDates, joinedInMonth } from "@/lib/joined";

function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString("ja-JP")}`;
}

function getMonthOptions(): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    options.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: `${d.getFullYear()}年${d.getMonth() + 1}月`,
    });
  }
  return options;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

interface MonthFigures {
  month:        string;
  revenue:      number;
  trainerPayout: number;
  salesPayout:  number;
  rentalCost:   number;
  hourlyPayout: number;
  expenseTotal: number;
  paymentFee:   number;
  /** 単発の仕事（マシン設置など）の外注費。売上には単発の仕事のいただいた金額が入っている */
  sideJobCost:  number;
  profit:       number;
}

export function computeMonth(
  month: string,
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  completedTrialLessons: TrialLesson[],
  ctx: CommissionContext,
  hourlyTasks: HourlyTask[],
  expenses: Expense[],
  payments: FeeablePayment[],
  sideJobs: SideJob[] = [],
): MonthFigures {
  const inMonth = lessons.filter((l) => isoToMonth(l.scheduledAt) === month);
  const trialsInMonth = completedTrialLessons.filter((t) => isoToMonth(t.scheduledAt) === month);
  // 売上 = レッスン + 体験 + 入会金（契約成功した体験に付く。歩合は付かず会社の取り分）
  // 単発の仕事（マシン設置など）：いただいた金額は売上、外注費は利益から引く
  const side = sideJobTotals(sideJobs, month);
  const revenue = inMonth.reduce((s, l) => s + resolveLessonFee(l, ctx), 0)
    + trialsInMonth.reduce((s, t) => s + resolveTrialFee(t, ctx) + enrollmentFeeOf(t, ctx.customers), 0)
    + side.revenue;
  // 場所利用料はレンタルジム代とFCT店舗の利用料。体験レッスン分も差し引く
  const rentalCost = inMonth.reduce((s, l) => s + (l.rentalGymFee ?? 0) + (l.fctStoreFee ?? 0) + (l.avenirStoreFee ?? 0) + (l.storeFee ?? 0), 0)
    + trialsInMonth.reduce((s, t) => s + (t.rentalGymFee ?? 0) + (t.fctStoreFee ?? 0) + (t.avenirStoreFee ?? 0) + (t.storeFee ?? 0), 0);
  const trainerPayout = buildTrainerEntries(lessons, completedTrialLessons, month, ctx).reduce((s, e) => s + e.total, 0);
  const salesPayout = buildSalesEntries(lessons, trialLessons, month, ctx, completedTrialLessons).reduce((s, e) => s + e.total, 0);
  // 業務（時給）は完了したぶんだけ支払う。予定のままのものは含めない
  const hourlyPayout = buildHourlyEntries(hourlyTasks, month).reduce((s, e) => s + e.total, 0);
  const expenses_ = expenseTotal(expenses, month);
  // カード決済の手数料。入金された月で引く（カード会社に引かれるのが入金のタイミングのため）
  const paymentFee = feeTotal(payments, month);
  return {
    month, revenue, trainerPayout, salesPayout, rentalCost,
    hourlyPayout, expenseTotal: expenses_, paymentFee, sideJobCost: side.cost,
    profit: revenue - trainerPayout - salesPayout - rentalCost - hourlyPayout - expenses_ - paymentFee - side.cost,
  };
}

/** 先月ぶんの集計。day を渡すと「先月の同じ日まで」で数える */
interface YearFigures extends Omit<MonthFigures, "month"> {
  year: number;
  /** 何か月ぶんか（今年なら今月まで）。月平均を出すのに使う */
  months: number;
}

/**
 * 1年ぶんの数字。
 *
 * 売上も支払も経費も、月ごとの数字をそのまま足せばいいので、月の計算を積み上げる。
 *
 * throughMonth を渡すとその月までで止める。
 * 年の途中で「去年より増えた／減った」を見るとき、去年まるごとと比べると
 * 毎年1月に必ず「大幅減」と出てしまうため、去年も同じ時期までで数える。
 */
export function computeYear(
  year: number,
  throughMonth: number,          // 1〜12
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  completedTrialLessons: TrialLesson[],
  ctx: CommissionContext,
  hourlyTasks: HourlyTask[],
  expenses: Expense[],
  payments: FeeablePayment[],
  sideJobs: SideJob[] = [],
): YearFigures {
  const months = Math.min(Math.max(throughMonth, 1), 12);
  const out: YearFigures = {
    year, months,
    revenue: 0, trainerPayout: 0, salesPayout: 0, rentalCost: 0,
    hourlyPayout: 0, expenseTotal: 0, paymentFee: 0, sideJobCost: 0, profit: 0,
  };
  for (let m = 1; m <= months; m++) {
    const f = computeMonth(
      `${year}-${String(m).padStart(2, "0")}`,
      lessons, trialLessons, completedTrialLessons, ctx, hourlyTasks, expenses, payments, sideJobs,
    );
    out.revenue       += f.revenue;
    out.trainerPayout += f.trainerPayout;
    out.salesPayout   += f.salesPayout;
    out.rentalCost    += f.rentalCost;
    out.hourlyPayout  += f.hourlyPayout;
    out.expenseTotal  += f.expenseTotal;
    out.paymentFee    += f.paymentFee;
    out.sideJobCost   += f.sideJobCost;
    out.profit        += f.profit;
  }
  return out;
}

function computeMonthUpTo(
  month: string,
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  completedTrialLessons: TrialLesson[],
  ctx: CommissionContext,
  hourlyTasks: HourlyTask[],
  expenses: Expense[],
  payments: FeeablePayment[],
  day: number | null,
  sideJobs: SideJob[] = [],
): MonthFigures {
  return computeMonth(
    month,
    upTo(lessons, day, (l) => l.scheduledAt),
    upTo(trialLessons, day, (t) => t.scheduledAt),
    upTo(completedTrialLessons, day, (t) => t.scheduledAt),
    ctx,
    upTo(hourlyTasks, day, (t) => t.scheduledAt),
    upTo(expenses, day, (e) => e.incurredOn),
    upTo(payments, day, (p) => p.paidAt),
    upTo(sideJobs, day, (j) => j.doneOn),
  );
}

// ─── KPIカードの内訳（タップで表示） ─────────────────────
type BreakdownKind = "revenue" | "trainer" | "sales" | "rental" | "hourly" | "expense" | "cardfee" | "sidejob" | "profit";

const BREAKDOWN_LABEL: Record<BreakdownKind, string> = {
  revenue: "売上",
  trainer: "トレーナー支払",
  sales:   "営業支払",
  rental:  "場所利用料",
  hourly:  "業務（時給）",
  sidejob: "外注費（単発の仕事）",
  expense: "経費",
  cardfee: "決済手数料",
  profit:  "利益",
};

interface BreakdownRow {
  key:    string;
  label:  string;
  count:  number;
  amount: number;
  /** 1件ずつの中身（売上の内訳で、行を押すと開く）。日付の新しい順に並べて出す */
  items?: BreakdownItem[];
}

interface BreakdownItem {
  key:    string;
  /** ISO の日時（並べる・日付を出すのに使う） */
  at:     string;
  label:  string;
  sub:    string;
  amount: number;
}

interface MonthBreakdown {
  revenueByCourse: BreakdownRow[];
  /** 売上をお客さま別に（2026-12-04 尚樹「売上のさらに詳細をここからパッと見れるように」） */
  revenueByCustomer: BreakdownRow[];
  trainers:        TrainerEntry[];
  sales:           SalesEntry[];
  rentalByGym:     BreakdownRow[];
  hourly:          HourlyEntry[];
  expenses:        Expense[];
  feeRows:         BreakdownRow[];
  sideJobs:        SideJob[];
}

// computeMonth と同じ計算（resolveLessonFee・buildTrainerEntries 等）で集計するので、合計はカードの金額と一致する
function computeBreakdown(
  month: string,
  lessons: Lesson[],
  trialLessons: TrialLesson[],
  completedTrialLessons: TrialLesson[],
  ctx: CommissionContext,
  gymNames: Map<string, string>,
  fctStoreNames: Map<string, string>,
  avenirStoreNames: Map<string, string>,
  storeNames: Map<string, string>,
  hourlyTasks: HourlyTask[],
  expenses: Expense[],
  payments: FeeablePayment[],
  sideJobs: SideJob[] = [],
): MonthBreakdown {
  const inMonth = lessons.filter((l) => isoToMonth(l.scheduledAt) === month);
  const trialsInMonth = completedTrialLessons.filter((t) => isoToMonth(t.scheduledAt) === month);

  const add = (map: Map<string, BreakdownRow>, key: string, label: string, amount: number) => {
    const row = map.get(key) ?? { key, label, count: 0, amount: 0 };
    row.count += 1;
    row.amount += amount;
    map.set(key, row);
  };
  const sorted = (map: Map<string, BreakdownRow>) => Array.from(map.values()).sort((a, b) => b.amount - a.amount);

  // 売上: コース別とお客さま別。どちらの行も、押すと1件ずつ（日付・お客さま・担当・金額）を開ける。
  // ここはカードを押したときだけ計算する（画面を開いたときには作らない）。読み込みは増えない（すでに手元にあるレッスンから作る）。
  const byCourse = new Map<string, BreakdownRow>();
  const byCustomer = new Map<string, BreakdownRow>();
  const addItem = (map: Map<string, BreakdownRow>, key: string, label: string, item: BreakdownItem) => {
    add(map, key, label, item.amount);
    const row = map.get(key)!;
    (row.items ??= []).push(item);
  };
  const who = (name?: string) => name || "担当なし";
  for (const l of inMonth) {
    const course = l.course || "コース未設定";
    const amount = resolveLessonFee(l, ctx);
    const base = { key: `l:${l.id}`, at: l.scheduledAt, amount };
    addItem(byCourse, course, course, { ...base, label: `${mdLabel(l.scheduledAt)} ${l.customerName}`, sub: who(l.trainerMemberName) });
    addItem(byCustomer, l.customerId, l.customerName || "（名前なし）", { ...base, label: `${mdLabel(l.scheduledAt)} ${course}`, sub: who(l.trainerMemberName) });
  }
  // 体験レッスンは料金区分（既定=体験レッスン）ごとに計上する
  for (const t of trialsInMonth) {
    const course = trialCourseLabel(t.course);
    const amount = resolveTrialFee(t, ctx);
    const base = { key: `t:${t.id}`, at: t.scheduledAt, amount };
    addItem(byCourse, course, course, { ...base, label: `${mdLabel(t.scheduledAt)} ${t.customerName}`, sub: who(t.trainerMemberName) });
    addItem(byCustomer, t.customerId, t.customerName || "（名前なし）", { ...base, label: `${mdLabel(t.scheduledAt)} ${course}`, sub: who(t.trainerMemberName) });
    const enroll = enrollmentFeeOf(t, ctx.customers);
    if (enroll > 0) {
      const e = { key: `e:${t.id}`, at: t.scheduledAt, amount: enroll };
      addItem(byCourse, "入会金", "入会金", { ...e, label: `${mdLabel(t.scheduledAt)} ${t.customerName}`, sub: "体験で入会" });
      addItem(byCustomer, t.customerId, t.customerName || "（名前なし）", { ...e, label: `${mdLabel(t.scheduledAt)} 入会金`, sub: "体験で入会" });
    }
  }

  // 単発の仕事（マシン設置など）は内容ごとにまとめて、いただいた金額で計上する
  for (const j of sideJobsInMonth(sideJobs, month)) {
    const item = { key: `j:${j.id}`, at: j.doneOn, amount: j.amount, label: `${mdLabel(j.doneOn)} ${j.title}`, sub: j.client || "単発の仕事" };
    addItem(byCourse, `side:${j.title}`, `単発の仕事／${j.title}`, item);
    addItem(byCustomer, `side:${j.client ?? j.id}`, j.client ? `${j.client}（単発の仕事）` : "単発の仕事", item);
  }

  // 場所利用料: レンタルジム・FCT店舗・アヴニール店舗別（通常レッスン＋体験レッスン）
  const byGym = new Map<string, BreakdownRow>();
  for (const l of [...inMonth, ...trialsInMonth]) {
    if (l.rentalGymFee) {
      const name = (l.rentalGymId && gymNames.get(l.rentalGymId)) || l.location || "不明なジム";
      add(byGym, l.rentalGymId ?? `location:${name}`, name, l.rentalGymFee);
    }
    if (l.fctStoreFee) {
      const name = (l.fctStoreId && fctStoreNames.get(l.fctStoreId)) || l.location || "不明なFCT店舗";
      add(byGym, l.fctStoreId ?? `fct:${name}`, name, l.fctStoreFee);
    }
    if (l.avenirStoreFee) {
      const name = (l.avenirStoreId && avenirStoreNames.get(l.avenirStoreId)) || l.location || "不明なアヴニール店舗";
      add(byGym, l.avenirStoreId ?? `avenir:${name}`, name, l.avenirStoreFee);
    }
    if (l.storeFee) {
      const name = (l.storeId && storeNames.get(l.storeId)) || l.location || "不明な店舗";
      add(byGym, l.storeId ?? `store:${name}`, name, l.storeFee);
    }
  }

  return {
    revenueByCourse: sorted(byCourse),
    revenueByCustomer: sorted(byCustomer),
    trainers:        buildTrainerEntries(lessons, completedTrialLessons, month, ctx),
    sales:           buildSalesEntries(lessons, trialLessons, month, ctx, completedTrialLessons),
    rentalByGym:     sorted(byGym),
    hourly:          buildHourlyEntries(hourlyTasks, month),
    expenses:        expensesInMonth(expenses, month),
    sideJobs:        sideJobsInMonth(sideJobs, month),
    // 手数料は決済の種類（タッチ／キー入力／PayPay）ごとにまとめる
    feeRows:         sorted(feePayments(payments, month).reduce((map, p) => {
      const label = p.method ?? "カード";
      add(map, label, `${label}`, p.fee);
      return map;
    }, new Map<string, BreakdownRow>())),
  };
}

function mdLabel(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function byDate<T extends { scheduledAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

function KpiCard({
  icon, label, value, prev, goodWhenUp, accent, sub, onClick,
}: {
  icon: React.ReactNode; label: string; value: number; prev?: number | null;
  goodWhenUp?: boolean; accent: string; sub?: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-white rounded-2xl border border-gray-200 p-4 hover:border-blue-300 hover:shadow-sm active:bg-gray-50 transition"
    >
      <span className={cn("text-xs font-semibold flex items-center gap-1.5 mb-1", accent)}>
        {icon} {label}
        <ChevronRight size={12} className="ml-auto text-gray-300" />
      </span>
      <span className="block text-xl font-bold text-gray-900 tabular-nums">
        {yen(value)}<Delta now={value} prev={prev} goodWhenUp={goodWhenUp} />
      </span>
      {sub && <span className="block text-[11px] text-gray-400 mt-0.5">{sub}</span>}
    </button>
  );
}

function BreakdownLine({ label, sub, amount, strong, compact }: {
  label: string; sub?: string; amount: number; strong?: boolean; compact?: boolean;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", compact ? "py-1.5" : "py-2.5 border-b border-gray-100 last:border-0")}>
      <div className="min-w-0">
        <p className={cn("truncate", compact ? "text-xs text-gray-700" : "text-sm text-gray-800", strong && "font-semibold")}>{label}</p>
        {sub && <p className="text-[11px] text-gray-400 truncate">{sub}</p>}
      </div>
      <p className={cn("tabular-nums flex-shrink-0", compact ? "text-xs text-gray-700" : "text-sm text-gray-900", strong && "font-bold")}>{yen(amount)}</p>
    </div>
  );
}

function EmptyBreakdown() {
  return <p className="text-sm text-gray-400 text-center py-6">この月の対象はありません</p>;
}

function GroupedRows({ rows, unit, note }: { rows: BreakdownRow[]; unit: string; note: string }) {
  if (rows.length === 0) return <EmptyBreakdown />;
  return (
    <div>
      {rows.map((r) => <BreakdownLine key={r.key} label={r.label} sub={`${r.count}${unit}`} amount={r.amount} />)}
      <p className="text-[11px] text-gray-400 mt-3">{note}</p>
    </div>
  );
}

// 売上の内訳：「コース別｜お客さま別」を切り替え、行を押すと1件ずつ（日付・お客さま・担当・金額）を開く
function RevenueBreakdown({ byCourse, byCustomer }: { byCourse: BreakdownRow[]; byCustomer: BreakdownRow[] }) {
  const [view, setView] = useState<"course" | "customer">("course");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const rows = view === "course" ? byCourse : byCustomer;
  if (byCourse.length === 0) return <EmptyBreakdown />;
  return (
    <div>
      <div className={cn(tabsWrap, "mb-2 w-fit")}>
        {(["course", "customer"] as const).map((k) => (
          <button key={k} type="button" onClick={() => { setView(k); setOpenKey(null); }} className={tabButton(view === k, "sm")}>
            {k === "course" ? "コース別" : "お客さま別"}
          </button>
        ))}
      </div>
      {rows.map((r) => (
        <MemberRow
          key={r.key}
          label={r.label}
          sub={`${r.count}件`}
          amount={r.amount}
          open={openKey === r.key}
          onToggle={() => setOpenKey(openKey === r.key ? null : r.key)}
        >
          {[...(r.items ?? [])].sort((a, b) => b.at.localeCompare(a.at)).map((it) => (
            <BreakdownLine key={it.key} compact label={it.label} sub={it.sub} amount={it.amount} />
          ))}
        </MemberRow>
      ))}
      <p className="text-[11px] text-gray-400 mt-3">
        行を押すと1件ずつの内訳が開きます（日付・お客さま・担当）。回数券・月プランは入金額を回数で割った1回あたりの単価で計上しています。単発の仕事（マシン設置など）はいただいた金額で入っています。
      </p>
    </div>
  );
}

// 担当者ごとの行。タップでその人の明細を開閉する
function MemberRow({ label, sub, amount, open, onToggle, children }: {
  label: string; sub: string; amount: number; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div className="border-b border-gray-100 last:border-0">
      <button type="button" onClick={onToggle} className="w-full flex items-center justify-between gap-3 py-2.5 text-left">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-gray-800 truncate">{label}</span>
          <span className="block text-[11px] text-gray-400">{sub}</span>
        </span>
        <span className="flex items-center gap-1.5 flex-shrink-0">
          <span className="text-sm font-bold text-gray-900 tabular-nums">{yen(amount)}</span>
          <ChevronDown size={14} className={cn("text-gray-400 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && <div className="ml-1 mb-2 pl-3 border-l-2 border-gray-100">{children}</div>}
    </div>
  );
}

function TrainerBreakdown({ entries }: { entries: TrainerEntry[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (entries.length === 0) return <EmptyBreakdown />;
  return (
    <div>
      {entries.map((e) => (
        <MemberRow
          key={e.memberId}
          label={e.memberName}
          sub={`${e.lessons.length}件のレッスン`}
          amount={e.total}
          open={openId === e.memberId}
          onToggle={() => setOpenId(openId === e.memberId ? null : e.memberId)}
        >
          {byDate(e.lessons).map((l) => (
            <BreakdownLine key={l.lessonId} compact
              label={`${mdLabel(l.scheduledAt)} ${l.customerName}`}
              sub={`${l.course || "コース未設定"}・単価 ${yen(l.fee)}`}
              amount={l.commission} />
          ))}
        </MemberRow>
      ))}
      <p className="text-[11px] text-gray-400 mt-3">担当者ごとの歩合の合計です。タップするとレッスンごとの内訳を表示します。</p>
    </div>
  );
}

function SalesBreakdown({ entries }: { entries: SalesEntry[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (entries.length === 0) return <EmptyBreakdown />;
  return (
    <div>
      {entries.map((e) => (
        <MemberRow
          key={e.memberId}
          label={e.memberName}
          sub={`歩合 ${yen(e.lessonTotal)}（${e.lessons.length}件）・成約ボーナス ${yen(e.bonusTotal)}（${e.bonuses.length}件）`}
          amount={e.total}
          open={openId === e.memberId}
          onToggle={() => setOpenId(openId === e.memberId ? null : e.memberId)}
        >
          {byDate(e.bonuses).map((b) => (
            <BreakdownLine key={`bonus-${b.trialId}`} compact
              label={`${mdLabel(b.scheduledAt)} ${b.customerName}`} sub="成約ボーナス" amount={b.amount} />
          ))}
          {byDate(e.lessons).map((l) => (
            <BreakdownLine key={l.lessonId} compact
              label={`${mdLabel(l.scheduledAt)} ${l.customerName}`}
              sub={l.kind === "allowance" ? "グローバルチーム統括の手当（月）" : `${l.kind === "lead" ? `グローバル担当の特別手当 ${l.rate ?? 5}%・` : l.kind === "acquirer" ? `獲得者 ${l.rate}%・` : l.kind === "coordinator" ? `お客さま担当 ${l.rate}%・` : ""}${l.course || "コース未設定"}・単価 ${yen(l.fee)}${l.base != null ? `（場所代を引いて ${yen(l.base)}）` : ""}`}
              amount={l.commission} />
          ))}
        </MemberRow>
      ))}
      <p className="text-[11px] text-gray-400 mt-3">担当者ごとの歩合＋成約ボーナスの合計です。タップすると内訳を表示します。</p>
    </div>
  );
}

// スマホは下から出るシート、PCは中央のダイアログ
function BreakdownModal({ kind, monthLabel, figures, prevFigures, compareLabel, breakdown, margin, onClose }: {
  kind: BreakdownKind; monthLabel: string; figures: MonthFigures; prevFigures?: MonthFigures | null;
  compareLabel: string; breakdown: MonthBreakdown; margin: number; onClose: () => void;
}) {
  const pick = (f: MonthFigures): Record<BreakdownKind, number> => ({
    revenue: f.revenue, trainer: f.trainerPayout, sales: f.salesPayout,
    rental: f.rentalCost, hourly: f.hourlyPayout, expense: f.expenseTotal,
    cardfee: f.paymentFee, sidejob: f.sideJobCost, profit: f.profit,
  });
  const total = pick(figures);
  const prevTotal = prevFigures ? pick(prevFigures)[kind] : null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:w-[480px] rounded-t-3xl md:rounded-2xl p-5 pb-10 md:pb-5 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-4 md:hidden" />
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <p className="text-xs font-semibold text-gray-500">{monthLabel}の{BREAKDOWN_LABEL[kind]}の内訳</p>
            <p className="text-2xl font-bold text-gray-900 tabular-nums mt-0.5">{yen(total[kind])}</p>
            {prevTotal != null && (
              <p className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                {compareLabel} {yen(prevTotal)}
                <Delta now={total[kind]} prev={prevTotal} goodWhenUp={kind === "revenue" || kind === "profit"} />
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="閉じる" className="text-gray-400 hover:text-gray-600 transition">
            <X size={18} />
          </button>
        </div>
        {kind === "revenue" && <RevenueBreakdown byCourse={breakdown.revenueByCourse} byCustomer={breakdown.revenueByCustomer} />}
        {kind === "trainer" && <TrainerBreakdown entries={breakdown.trainers} />}
        {kind === "sales" && <SalesBreakdown entries={breakdown.sales} />}
        {kind === "rental" && (
          <GroupedRows rows={breakdown.rentalByGym} unit="回" note="レッスンに登録したレンタルジム代の合計です。" />
        )}
        {kind === "hourly" && (
          <GroupedRows
            rows={breakdown.hourly.map((e) => ({ key: e.memberId, label: e.memberName, count: e.tasks.length, amount: e.total }))}
            unit="件"
            note="完了した業務の時給ぶんの合計です。「予定」のままの業務は含まれていません。" />
        )}
        {kind === "expense" && (
          <GroupedRows
            rows={breakdown.expenses.map((e) => ({ key: e.id, label: `${e.category}／${e.title}`, count: 1, amount: e.amount }))}
            unit="件"
            note="経費マスタに登録した、この月の支出です。場所利用料はここには含まれません。" />
        )}
        {kind === "cardfee" && (
          <GroupedRows
            rows={breakdown.feeRows} unit="件"
            note="この月に入金された決済の手数料です。カードのタッチ2.5%、キー入力3.6%、PayPay3.25%。現金・振込には手数料はかかりません。" />
        )}
        {kind === "sidejob" && (
          <GroupedRows
            rows={breakdown.sideJobs.filter((j) => j.cost > 0).map((j) => ({
              key: j.id, label: `${j.title}${j.vendor ? `（${j.vendor}）` : ""}${j.client ? `／${j.client}` : ""}`, count: 1, amount: j.cost,
            }))}
            unit="件"
            note="単発の仕事（マシン設置など）で外注先に払う金額です。いただいた金額は売上に入っています。" />
        )}
        {kind === "profit" && (
          <div>
            <BreakdownLine label="売上" amount={figures.revenue} />
            <BreakdownLine label="− トレーナー支払" amount={figures.trainerPayout} />
            <BreakdownLine label="− 営業支払" amount={figures.salesPayout} />
            <BreakdownLine label="− 場所利用料" amount={figures.rentalCost} />
            <BreakdownLine label="− 業務（時給）" amount={figures.hourlyPayout} />
            <BreakdownLine label="− 経費" amount={figures.expenseTotal} />
            <BreakdownLine label="− 決済手数料" amount={figures.paymentFee} />
            {figures.sideJobCost > 0 && <BreakdownLine label="− 外注費（単発の仕事）" amount={figures.sideJobCost} />}
            <BreakdownLine label="＝ 利益" sub={`利益率 ${margin}%`} amount={figures.profit} strong />
            <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
              オーナーのレッスンは歩合の対象外なので、その売上はまるごとこの利益に残ります。
              つまりこの利益が、そのままオーナーの取り分です。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function RevenueDashboardClient({
  customers, lessons, trialLessons, completedTrialLessons, sessionPasses, customerPlans, lessonFees, sessionPassPriceMap, members, trainerRates, hourlyTasks, expenses, payments, sideJobs, rentalGyms, fctStores, avenirStores, stores, roles,
}: {
  customers:     Customer[];
  lessons:       Lesson[];
  trialLessons:  TrialLesson[];
  completedTrialLessons?: TrialLesson[];
  sessionPasses: SessionPass[];
  customerPlans: CustomerPlanRecord[];
  lessonFees?:   Record<string, number>;
  sessionPassPriceMap?: Record<number, Record<number, number>>;
  members:       { id: string; name: string; isOwner?: boolean; trainingPay?: number; trainingFrom?: string; trainingUntil?: string; rate?: number }[];
  trainerRates?: { memberId: string; customerId: string; rate: number }[];
  hourlyTasks?:  HourlyTask[];
  expenses?:     Expense[];
  payments?:     FeeablePayment[];
  sideJobs?:     SideJob[];
  rentalGyms?:   { id: string; name: string }[];
  fctStores?:    { id: string; name: string; rate?: number }[];
  avenirStores?: { id: string; name: string }[];
  stores?:       { id: string; name: string }[];
  /** 2027年1月からの報酬（獲得者・調整担当・割合） */
  roles?:        RoleContext;
}) {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [month, setMonth] = useState(currentMonth);
  const trialsCompleted = useMemo(() => completedTrialLessons ?? [], [completedTrialLessons]);
  const tasks = useMemo(() => hourlyTasks ?? [], [hourlyTasks]);
  const costs = useMemo(() => expenses ?? [], [expenses]);
  const jobs = useMemo(() => sideJobs ?? [], [sideJobs]);
  // 決済手数料は入金の記録と単発の仕事（カードでいただいたもの）を合わせて数える
  const paid = useMemo(() => [...(payments ?? []), ...sideJobPayments(jobs)], [payments, jobs]);

  // FCT経由のお客さまの売上は「単価の税抜 × 店舗の歩合率」で出すので、歩合率を渡す
  const fctRates = useMemo(
    () => (fctStores ?? []).map((f) => ({ id: f.id, rate: f.rate ?? FCT_DEFAULT_RATE })),
    [fctStores],
  );

  // 段階単価（まとめた人数の合計で単価が変わる契約）。請求書と同じ単価で歩合を出すため
  const tieredPrices = useMemo(() => tieredLessonPricesAll({ customers, lessons }), [customers, lessons]);

  const ctx = useMemo((): CommissionContext => (
    { customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctStores: fctRates, tieredPrices, roles }
  ), [customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctRates, tieredPrices, roles]);

  // 直近12か月（古い→新しい）
  const series = useMemo(() => {
    const months = [...monthOptions].reverse();
    return months.map((o) => {
      const f = computeMonth(o.value, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs);
      const [, m] = o.value.split("-");
      return { ...f, label: `${Number(m)}月` };
    });
  }, [monthOptions, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs]);

  const cur = useMemo(() => computeMonth(month, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs), [month, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs]);

  // 前月比。
  // 今月を見ているときだけ、先月も「同じ日まで」で数える。
  // 月の途中なのに先月まるごとと比べると、毎月の初めに必ず「大幅減」と出てしまうため。
  const [today] = useState(() => new Date().getDate());
  const compareDay = month === currentMonth() ? today : null;
  const compareLabel = compareDay == null ? "先月" : "先月の同じ日まで";
  const prev = useMemo(
    () => computeMonthUpTo(prevMonthOf(month), lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, compareDay, jobs),
    [month, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, compareDay, jobs],
  );

  const margin = cur.revenue > 0 ? Math.round((cur.profit / cur.revenue) * 100) : 0;
  const monthLabel = monthOptions.find((o) => o.value === month)?.label ?? month;

  // 年間の数字。選んでいる月の年を見る（7月を選べば「2026年の1〜7月」）
  const [selYear, selMonthNo] = useMemo(() => {
    const [y, m] = month.split("-").map((x) => parseInt(x, 10));
    return [y, m];
  }, [month]);
  const yearArgs = [lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs] as const;
  const yearCur = useMemo(
    () => computeYear(selYear, selMonthNo, ...yearArgs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selYear, selMonthNo, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs],
  );
  // 去年の「同じ時期まで」。年の途中で去年まるごとと比べると必ず減って見えるため
  const yearPrev = useMemo(
    () => computeYear(selYear - 1, selMonthNo, ...yearArgs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selYear, selMonthNo, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs],
  );
  // 去年の通年（12か月ぶん）。着地の目安として別に出す
  const lastYearFull = useMemo(
    () => computeYear(selYear - 1, 12, ...yearArgs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selYear, lessons, trialLessons, trialsCompleted, ctx, tasks, costs, paid, jobs],
  );
  const yearMargin = yearCur.revenue > 0 ? Math.round((yearCur.profit / yearCur.revenue) * 100) : 0;
  const fullYear = selMonthNo >= 12;

  // タップされたKPIカードの内訳（選択月）
  const [openCard, setOpenCard] = useState<BreakdownKind | null>(null);
  const gymNames = useMemo(() => new Map((rentalGyms ?? []).map((g) => [g.id, g.name])), [rentalGyms]);
  const fctStoreNames = useMemo(() => new Map((fctStores ?? []).map((f) => [f.id, f.name])), [fctStores]);
  const avenirStoreNames = useMemo(() => new Map((avenirStores ?? []).map((a) => [a.id, a.name])), [avenirStores]);
  const storeNames = useMemo(() => new Map((stores ?? []).map((v) => [v.id, v.name])), [stores]);
  const breakdown = useMemo(
    () => openCard ? computeBreakdown(month, lessons, trialLessons, trialsCompleted, ctx, gymNames, fctStoreNames, avenirStoreNames, storeNames, tasks, costs, paid, jobs) : null,
    [openCard, month, lessons, trialLessons, trialsCompleted, ctx, gymNames, fctStoreNames, avenirStoreNames, storeNames, tasks, costs, paid, jobs],
  );

  // 今月の実績（全体）
  const biz = useMemo(() => {
    const inMonth = (iso: string, m: string, day: number | null) => isoToMonth(iso) === m && withinDay(iso, day);
    // 入会＝初めて回数券を買った人・体験で成約した人（全員向けの「今月のFIT STAGE」と同じ数え方。lib/joined.ts）
    const joined = joinDates(sessionPasses, trialLessons);
    const nameOf = new Map(customers.map((c) => [c.id, c.fullName]));
    const count = (m: string, day: number | null) => ({
      newCustomers: joinedInMonth(joined, m, day).filter(([id]) => nameOf.has(id)).length,
      contracted:   trialLessons.filter((t) => inMonth(t.scheduledAt, m, day)).length,
    });
    const joinedNames = joinedInMonth(joined, month)
      .filter(([id]) => nameOf.has(id))
      .sort((a, b) => (a[1] < b[1] ? 1 : -1))
      .map(([id]) => nameOf.get(id)!);
    return {
      ...count(month, null),
      joinedNames,
      prev: count(prevMonthOf(month), compareDay),
      activeCustomers: customers.filter((c) => c.status === "active").length,
    };
  }, [customers, trialLessons, sessionPasses, month, compareDay]);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10">
      {/* ヘッダー */}
      <PageTitle
        title="経営ダッシュボード"
        sub="全体の売上・支払・利益（管理者のみ）"
      />

      {/* 月選択 */}
      <div className="flex items-center gap-3 mb-5">
        <label className="text-sm font-semibold text-gray-600">対象月</label>
        <select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {monthOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* KPI カード（タップで内訳） */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <KpiCard icon={<TrendingUp size={12} />} label="売上" value={cur.revenue} prev={prev.revenue} goodWhenUp accent="text-blue-600" sub="レッスン・体験・入会金・単発の仕事" onClick={() => setOpenCard("revenue")} />
        <KpiCard icon={<Users size={12} />} label="トレーナー支払" value={cur.trainerPayout} prev={prev.trainerPayout} accent="text-indigo-600" sub="歩合 50%（レッスン料金の半分）" onClick={() => setOpenCard("trainer")} />
        <KpiCard icon={<Briefcase size={12} />} label="営業支払" value={cur.salesPayout} prev={prev.salesPayout} accent="text-amber-600" sub="歩合＋成約ボーナス" onClick={() => setOpenCard("sales")} />
        <KpiCard icon={<Building2 size={12} />} label="場所利用料" value={cur.rentalCost} prev={prev.rentalCost} accent="text-rose-600" sub="レンタルジムの利用料" onClick={() => setOpenCard("rental")} />
        <KpiCard icon={<Clock size={12} />} label="業務（時給）" value={cur.hourlyPayout} prev={prev.hourlyPayout} accent="text-orange-600" sub="完了した業務の時給ぶん" onClick={() => setOpenCard("hourly")} />
        <KpiCard icon={<Receipt size={12} />} label="経費" value={cur.expenseTotal} prev={prev.expenseTotal} accent="text-slate-600" sub="家賃・広告費など" onClick={() => setOpenCard("expense")} />
        <KpiCard icon={<CreditCard size={12} />} label="決済手数料" value={cur.paymentFee} prev={prev.paymentFee} accent="text-rose-500" sub="カード2.5〜3.6% / PayPay3.25%" onClick={() => setOpenCard("cardfee")} />
        <KpiCard icon={<Hammer size={12} />} label="外注費（単発）" value={cur.sideJobCost} prev={prev.sideJobCost} accent="text-amber-600" sub="マシン設置などの外注先へ" onClick={() => setOpenCard("sidejob")} />
      </div>
      <button
        type="button"
        onClick={() => setOpenCard("profit")}
        className="w-full text-left bg-gradient-to-br from-green-600 to-green-500 rounded-2xl p-4 text-white shadow-sm shadow-green-200 mb-3 hover:brightness-105 transition"
      >
        <span className="text-xs font-semibold flex items-center gap-1.5 mb-1 text-green-50">
          <Wallet size={12} /> 利益
          <ChevronRight size={12} className="ml-auto text-green-100" />
        </span>
        <span className="block text-2xl font-bold tabular-nums">
          {yen(cur.profit)}<Delta now={cur.profit} prev={prev.profit} goodWhenUp onColor />
        </span>
        <span className="block text-[11px] text-green-100 mt-0.5">利益率 {margin}%</span>
      </button>

      {/* 内訳メモ */}
      <p className="text-[11px] text-gray-400 mb-4 px-1">
        利益 = 売上 − トレーナー支払 − 営業支払 − 場所利用料 − 業務（時給） − 経費 − 決済手数料。カードをタップすると内訳を表示します。
        <br />
        数字の横は{compareLabel}との増減です{compareDay != null && "（月の途中なので、先月も同じ日までで比べています）"}。
      </p>

      {/* 年間の数字。月のカードは選んだ1か月ぶんなので、年の合計を別に出す */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-4">
        <div className="flex items-baseline gap-2 mb-3">
          <Calendar size={13} className="text-gray-400 self-center" />
          <p className="text-sm font-bold text-gray-700">{yearCur.year}年の累計</p>
          <p className="text-[11px] text-gray-400">
            {fullYear ? "1〜12月（通年）" : `1〜${yearCur.months}月`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-1">
          <div>
            <p className="text-[11px] font-semibold text-gray-500">年間の売上</p>
            <p className="text-xl font-bold text-gray-900 tabular-nums flex items-baseline">
              {yen(yearCur.revenue)}
              <Delta now={yearCur.revenue} prev={yearPrev.revenue} goodWhenUp />
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">年間の利益</p>
            <p className="text-xl font-bold text-green-700 tabular-nums flex items-baseline">
              {yen(yearCur.profit)}
              <Delta now={yearCur.profit} prev={yearPrev.profit} goodWhenUp />
            </p>
          </div>
        </div>
        <p className="text-[11px] text-gray-400 mb-2">
          利益率 {yearMargin}%
          {yearPrev.revenue > 0 && (
            <>　去年の同じ時期まで 売上 {yen(yearPrev.revenue)}・利益 {yen(yearPrev.profit)}</>
          )}
        </p>

        <div className="border-t border-gray-100 pt-1">
          <BreakdownLine label="売上" amount={yearCur.revenue} compact />
          <BreakdownLine label="− トレーナー支払" amount={yearCur.trainerPayout} compact />
          <BreakdownLine label="− 営業支払" amount={yearCur.salesPayout} compact />
          <BreakdownLine label="− 場所利用料" amount={yearCur.rentalCost} compact />
          <BreakdownLine label="− 業務（時給）" amount={yearCur.hourlyPayout} compact />
          <BreakdownLine label="− 経費" amount={yearCur.expenseTotal} compact />
          <BreakdownLine label="− 決済手数料" amount={yearCur.paymentFee} compact />
          {yearCur.sideJobCost > 0 && <BreakdownLine label="− 外注費（単発の仕事）" amount={yearCur.sideJobCost} compact />}
          <BreakdownLine label="＝ 年間の利益" amount={yearCur.profit} strong compact />
        </div>

        <div className="border-t border-gray-100 mt-2 pt-2 space-y-0.5">
          <p className="text-[11px] text-gray-500">
            月あたりの平均　売上 <span className="font-semibold text-gray-800">{yen(yearCur.revenue / yearCur.months)}</span>
            ・利益 <span className="font-semibold text-gray-800">{yen(yearCur.profit / yearCur.months)}</span>
          </p>
          {!fullYear && yearCur.months > 0 && (
            <p className="text-[11px] text-gray-500">
              このペースなら年末は　売上 <span className="font-semibold text-gray-800">{yen(yearCur.revenue / yearCur.months * 12)}</span>
              ・利益 <span className="font-semibold text-gray-800">{yen(yearCur.profit / yearCur.months * 12)}</span>
            </p>
          )}
          {lastYearFull.revenue > 0 && (
            <p className="text-[11px] text-gray-400">
              {lastYearFull.year}年の通年は 売上 {yen(lastYearFull.revenue)}・利益 {yen(lastYearFull.profit)}
            </p>
          )}
        </div>
      </div>

      {openCard && breakdown && (
        <BreakdownModal kind={openCard} monthLabel={monthLabel} figures={cur} prevFigures={prev} compareLabel={compareLabel} breakdown={breakdown} margin={margin} onClose={() => setOpenCard(null)} />
      )}

      {/* 今月の実績（全体） */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <p className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 mb-1">
            <UserPlus size={12} className="text-gray-400" /> 入会
          </p>
          <p className="text-xl font-bold text-gray-900">
            {biz.newCustomers}<Delta now={biz.newCustomers} prev={biz.prev.newCustomers} goodWhenUp />
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">初めて回数券を買った人・体験で成約した人</p>
          {biz.joinedNames.length > 0 && (
            <p className="text-[11px] text-gray-600 mt-0.5">
              {biz.joinedNames.slice(0, 6).join("・")}{biz.joinedNames.length > 6 ? ` ほか${biz.joinedNames.length - 6}名` : ""}
            </p>
          )}
          <p className="text-[11px] text-gray-400 mt-0.5">在籍中 {biz.activeCustomers}名</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <p className="text-xs font-semibold text-gray-500 flex items-center gap-1.5 mb-1">
            <Award size={12} className="text-green-500" /> 成約
          </p>
          <p className="text-xl font-bold text-gray-900">
            {biz.contracted}<Delta now={biz.contracted} prev={biz.prev.contracted} goodWhenUp />
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            体験からの成約数{biz.prev.contracted > 0 && `・${compareLabel} ${biz.prev.contracted}件`}
          </p>
        </div>
      </div>

      {/* 12か月トレンド: 売上/支払の積み上げ＋利益ライン */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-4">
        <p className="text-sm font-bold text-gray-700 mb-3">直近12か月の推移</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false}
                tickFormatter={(v: number) => v >= 10000 ? `${Math.round(v / 10000)}万` : `${v}`} />
              <Tooltip
                formatter={(v, name) => [yen(Number(v)), name as string]}
                labelStyle={{ fontSize: 12, fontWeight: 600 }}
                contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #e5e7eb" }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="trainerPayout" name="トレーナー支払" stackId="pay" fill="#818cf8" radius={[0, 0, 0, 0]} />
              <Bar dataKey="salesPayout" name="営業支払" stackId="pay" fill="#fbbf24" radius={[0, 0, 0, 0]} />
              <Bar dataKey="rentalCost" name="場所利用料" stackId="pay" fill="#fb7185" radius={[0, 0, 0, 0]} />
              <Bar dataKey="profit" name="利益" stackId="pay" fill="#34d399" radius={[3, 3, 0, 0]} />
              <Line type="monotone" dataKey="revenue" name="売上" stroke="#2563eb" strokeWidth={2} dot={{ r: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-gray-400 mt-2 text-center">
          積み上げ棒（支払＋ジム代＋利益）＝売上。折れ線は売上。
        </p>
      </div>

      {/* 月別テーブル */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 overflow-x-auto">
        <p className="text-sm font-bold text-gray-700 mb-3">月別明細</p>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-gray-400 border-b border-gray-100">
              <th className="text-left py-1.5 pr-3 font-medium">月</th>
              <th className="text-right py-1.5 pr-3 font-medium">売上</th>
              <th className="text-right py-1.5 pr-3 font-medium">ﾄﾚｰﾅｰ</th>
              <th className="text-right py-1.5 pr-3 font-medium">営業</th>
              <th className="text-right py-1.5 pr-3 font-medium">ｼﾞﾑ代</th>
              <th className="text-right py-1.5 font-medium">利益</th>
            </tr>
          </thead>
          <tbody>
            {[...series].reverse().map((m) => (
              <tr key={m.month} className={cn(
                "border-b border-gray-50 last:border-0",
                m.month === month && "bg-blue-50/50"
              )}>
                <td className="py-1.5 pr-3 text-gray-700">{m.label}</td>
                <td className="py-1.5 pr-3 text-right text-gray-700 tabular-nums">{yen(m.revenue)}</td>
                <td className="py-1.5 pr-3 text-right text-indigo-600 tabular-nums">{yen(m.trainerPayout)}</td>
                <td className="py-1.5 pr-3 text-right text-amber-600 tabular-nums">{yen(m.salesPayout)}</td>
                <td className="py-1.5 pr-3 text-right text-rose-600 tabular-nums">{yen(m.rentalCost)}</td>
                <td className="py-1.5 text-right font-semibold text-green-600 tabular-nums">{yen(m.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
