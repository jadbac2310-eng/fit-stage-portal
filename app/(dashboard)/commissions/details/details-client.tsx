"use client";

import { useMemo, useState } from "react";
import { MapPin, Building2 } from "lucide-react";
import { MemberLabel } from "@/components/ui/member-label";
import type { Customer } from "@/lib/customers-types";
import { CUSTOMER_TYPE_LABEL } from "@/lib/customers-types";
import type { Lesson } from "@/lib/lessons-types";
import type { TrialLesson } from "@/lib/trial-lessons-types";
import type { SessionPass } from "@/lib/session-passes-types";
import type { CustomerPlanRecord } from "@/lib/customer-plans-types";
import {
  isoToMonth,
  resolveLessonFee,
  resolveTrainerRate,
  resolveLessonTrainerRate,
  resolveTrainerPay,
  resolveLessonTrainerPay,
  resolveTrialFee,
  type CommissionContext,
} from "@/lib/commissions";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { trialCourseLabel } from "@/lib/trial-lessons-types";
import { cn } from "@/lib/cn";
import { FCT_DEFAULT_RATE } from "@/lib/fct-types";
import { PageTitle } from "@/components/ui/page-title";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, monthLabel, weekdayLabel, courseLabel, type Lang } from "@/lib/i18n";

const CUSTOMER_TYPE_EN: Record<string, string> = { "個人": "Individual", "法人": "Corporate" };

// ─── 月選択肢生成（直近12か月） ─────────────────────────
function getMonthOptions(lang: Lang): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = monthLabel(lang, d.getFullYear(), d.getMonth() + 1);
    options.push({ value, label });
  }
  return options;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  const weekday = weekdayLabel(lang, d.getDay());
  return `${d.getMonth() + 1}/${d.getDate()}(${weekday})`;
}

function yen(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

// ─── 1レッスンの明細行 ────────────────────────────────────
interface DetailRow {
  lessonId:      string;
  scheduledAt:   string;
  customerName:  string;
  customerType:  string;
  course:        string;
  fee:           number;
  ratePercent:   number;
  /** 歩合率ではなく「1レッスンにつき○円」の固定払い */
  fixedPay?:     boolean;
  commission:    number;
  sameDayCancel?: boolean;
  planNote?:     string;
  sessionPassNote?: string;
  rentalGymNote?: string;
  storeNote?:    string;
  fctStoreNote?: string;
  avenirStoreNote?: string;
}

interface TrainerGroup {
  memberId:   string;
  memberName: string;
  avatarUrl?: string;
  rows:       DetailRow[];
  feeTotal:   number;
  commissionTotal: number;
}

export function DetailsClient({
  customers,
  lessons,
  trialLessons,
  sessionPasses,
  customerPlans,
  lessonFees,
  sessionPassPriceMap,
  members,
  trainerRates,
  rentalGyms,
  stores,
  fctStores = [],
  avenirStores = [],
}: {
  customers:     Customer[];
  lessons:       Lesson[];
  trialLessons?: TrialLesson[];
  sessionPasses: SessionPass[];
  customerPlans: CustomerPlanRecord[];
  lessonFees?:   Record<string, number>;
  sessionPassPriceMap?: Record<number, Record<number, number>>;
  members:       { id: string; name: string; avatarUrl?: string; isOwner?: boolean; trainingPay?: number; trainingFrom?: string; trainingUntil?: string; rate?: number }[];
  trainerRates:  { memberId: string; customerId: string; rate: number }[];
  rentalGyms:    { id: string; name: string; fee: number }[];
  stores:        { id: string; name: string }[];
  fctStores?:    { id: string; name: string; fee?: number; rate?: number }[];
  avenirStores?: { id: string; name: string; fee?: number }[];
}) {
  const lang = useLang();
  const tt = makeT(lang);
  const monthOptions = useMemo(() => getMonthOptions(lang), [lang]);
  const [month, setMonth] = useState(currentMonth);

  // FCT経由のお客さまの売上は「単価の税抜 × 店舗の歩合率」で出すので、歩合率を渡す
  const fctRates = useMemo(
    () => (fctStores ?? []).map((f) => ({ id: f.id, rate: f.rate ?? FCT_DEFAULT_RATE })),
    [fctStores],
  );

  // 段階単価（まとめた人数の合計で単価が変わる契約）。請求書と同じ単価で歩合を出すため
  const tieredPrices = useMemo(() => tieredLessonPricesAll({ customers, lessons }), [customers, lessons]);

  const ctx = useMemo((): CommissionContext => (
    { customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctStores: fctRates, tieredPrices }
  ), [customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctRates, tieredPrices]);

  const customerTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customers) map.set(c.id, CUSTOMER_TYPE_LABEL[c.customerType]);
    return map;
  }, [customers]);

  const rentalGymMap = useMemo(() => new Map(rentalGyms.map((g) => [g.id, g])), [rentalGyms]);
  const storeMap     = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const fctStoreMap  = useMemo(() => new Map(fctStores.map((f) => [f.id, f])), [fctStores]);
  const avenirStoreMap = useMemo(() => new Map(avenirStores.map((a) => [a.id, a])), [avenirStores]);

  const groups = useMemo((): TrainerGroup[] => {
    const filtered = lessons
      .filter((l) => isoToMonth(l.scheduledAt) === month && l.trainerMemberId)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

    const map = new Map<string, TrainerGroup>();

    for (const l of filtered) {
      const tid = l.trainerMemberId!;
      const member = members.find((m) => m.id === tid);
      const fee = resolveLessonFee(l, ctx);
      const rate = resolveLessonTrainerRate(tid, l, ctx);
      const pay = resolveLessonTrainerPay(tid, l, ctx);
      const commission = pay.amount;

      // 回数券の内訳
      let sessionPassNote: string | undefined;
      if (l.sessionPassId) {
        const pass = sessionPasses.find((p) => p.id === l.sessionPassId);
        if (pass) {
          sessionPassNote = tt(
            `残${pass.remainingCount}/${pass.totalCount}回・${pass.personCount}名様${pass.price != null ? `・${yen(pass.price)}` : ""}`,
            `${pass.remainingCount}/${pass.totalCount} left · ${pass.personCount} ${pass.personCount === 1 ? "person" : "people"}${pass.price != null ? ` · ${yen(pass.price)}` : ""}`,
          );
        }
      }

      // 月プランの内訳（同一ロジックで適用中のプランを照合）
      let planNote: string | undefined;
      const course = l.course ?? "";
      if (course.startsWith("月")) {
        const date = l.scheduledAt.slice(0, 10);
        const plan = customerPlans.find(
          (p) => p.customerId === l.customerId && p.plan === course &&
                 p.startedAt <= date && (!p.endedAt || p.endedAt >= date)
        );
        if (plan) {
          planNote = `${plan.startedAt}〜${plan.endedAt ?? ""}${plan.price != null ? tt(`・${yen(plan.price)}/月`, ` · ${yen(plan.price)}/mo`) : ""}`;
        }
      }

      // レンタルジム・店舗の内訳
      let rentalGymNote: string | undefined;
      if (l.rentalGymId) {
        const gym = rentalGymMap.get(l.rentalGymId);
        const gymFee = l.rentalGymFee ?? gym?.fee;
        rentalGymNote = `${gym?.name ?? tt("不明なジム", "Unknown gym")}${gymFee != null ? `・${yen(gymFee)}` : ""}`;
      }
      let storeNote: string | undefined;
      if (l.storeId) {
        storeNote = storeMap.get(l.storeId)?.name ?? tt("不明な店舗", "Unknown studio");
      }
      // FCT店舗（レンタルジムと同じく利用料を併記する）
      let fctStoreNote: string | undefined;
      if (l.fctStoreId || l.fctStoreFee != null) {
        const fct = l.fctStoreId ? fctStoreMap.get(l.fctStoreId) : undefined;
        const fee = l.fctStoreFee ?? fct?.fee;
        fctStoreNote = `${fct?.name ?? tt("不明なFCT店舗", "Unknown FCT venue")}${fee != null ? `・${yen(fee)}` : ""}`;
      }
      let avenirStoreNote: string | undefined;
      if (l.avenirStoreId || l.avenirStoreFee != null) {
        const av = l.avenirStoreId ? avenirStoreMap.get(l.avenirStoreId) : undefined;
        const fee = l.avenirStoreFee ?? av?.fee;
        avenirStoreNote = `${av?.name ?? tt("不明なアヴニール店舗", "Unknown Avenir venue")}${fee != null ? `・${yen(fee)}` : ""}`;
      }

      const ensureGroup = (id: string, name: string, avatarUrl?: string) => {
        if (!map.has(id)) map.set(id, { memberId: id, memberName: name, avatarUrl, rows: [], feeTotal: 0, commissionTotal: 0 });
        return map.get(id)!;
      };

      const group = ensureGroup(tid, member?.name ?? l.trainerMemberName ?? tid, member?.avatarUrl);
      group.rows.push({
        lessonId: l.id,
        scheduledAt: l.scheduledAt,
        customerName: l.customerName,
        customerType: customerTypeMap.get(l.customerId) ?? "個人",
        course, fee, ratePercent: Math.round(rate * 100), commission, fixedPay: pay.fixed,
        sameDayCancel: l.status === "cancelled_same_day",
        planNote, sessionPassNote, rentalGymNote, storeNote, fctStoreNote, avenirStoreNote,
      });
      group.feeTotal += fee;
      group.commissionTotal += commission;
    }

    // 体験レッスン（完了分）もトレーナー歩合に含める
    const filteredTrials = (trialLessons ?? [])
      .filter((t) => isoToMonth(t.scheduledAt) === month && t.trainerMemberId)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

    for (const t of filteredTrials) {
      const tid = t.trainerMemberId!;
      const member = members.find((m) => m.id === tid);
      const rate = resolveTrainerRate(tid, t.customerId, ctx, t.scheduledAt);
      const fee = resolveTrialFee(t, ctx);
      const pay = resolveTrainerPay(tid, t.customerId, fee, ctx, t.scheduledAt);
      const commission = pay.amount;

      // 体験レッスンのレンタルジム・店舗の内訳（通常レッスンと同じ見せ方）
      let trialGymNote: string | undefined;
      if (t.rentalGymId) {
        const gym = rentalGymMap.get(t.rentalGymId);
        const gymFee = t.rentalGymFee ?? gym?.fee;
        trialGymNote = `${gym?.name ?? tt("不明なジム", "Unknown gym")}${gymFee != null ? `・${yen(gymFee)}` : ""}`;
      }
      const trialStoreNote = t.storeId ? (storeMap.get(t.storeId)?.name ?? tt("不明な店舗", "Unknown studio")) : undefined;
      let trialFctNote: string | undefined;
      if (t.fctStoreId || t.fctStoreFee != null) {
        const fct = t.fctStoreId ? fctStoreMap.get(t.fctStoreId) : undefined;
        const fee = t.fctStoreFee ?? fct?.fee;
        trialFctNote = `${fct?.name ?? tt("不明なFCT店舗", "Unknown FCT venue")}${fee != null ? `・${yen(fee)}` : ""}`;
      }
      let trialAvenirNote: string | undefined;
      if (t.avenirStoreId || t.avenirStoreFee != null) {
        const av = t.avenirStoreId ? avenirStoreMap.get(t.avenirStoreId) : undefined;
        const fee = t.avenirStoreFee ?? av?.fee;
        trialAvenirNote = `${av?.name ?? tt("不明なアヴニール店舗", "Unknown Avenir venue")}${fee != null ? `・${yen(fee)}` : ""}`;
      }

      if (!map.has(tid)) {
        map.set(tid, { memberId: tid, memberName: member?.name ?? t.trainerMemberName ?? tid, avatarUrl: member?.avatarUrl, rows: [], feeTotal: 0, commissionTotal: 0 });
      }
      const group = map.get(tid)!;
      group.rows.push({
        lessonId: `trial-${t.id}`,
        scheduledAt: t.scheduledAt,
        customerName: t.customerName,
        customerType: customerTypeMap.get(t.customerId) ?? "個人",
        course: trialCourseLabel(t.course), fee, ratePercent: Math.round(rate * 100), commission, fixedPay: pay.fixed,
        rentalGymNote: trialGymNote, storeNote: trialStoreNote, fctStoreNote: trialFctNote, avenirStoreNote: trialAvenirNote,
      });
      group.feeTotal += fee;
      group.commissionTotal += commission;
    }

    for (const g of map.values()) g.rows.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return Array.from(map.values()).sort((a, b) => b.commissionTotal - a.commissionTotal);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tt は lang から作るので lang だけを見る
  }, [lessons, trialLessons, month, ctx, members, sessionPasses, customerPlans, customerTypeMap, rentalGymMap, storeMap, fctStoreMap, avenirStoreMap, lang]);

  const grandTotalCommission = groups.reduce((s, g) => s + g.commissionTotal, 0);
  const grandTotalLessons    = groups.reduce((s, g) => s + g.rows.length, 0);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <PageTitle
        title={tt("月次レッスン明細（歩合確認用）", "Monthly lesson details (commission check)")}
        sub={tt("誰がいつ誰にレッスンし、歩合がいくらになるかを1件ずつ確認できます", "Who taught whom and when, and the commission for each lesson")}
      />

      {/* 月選択・合計 */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <label className="text-sm font-semibold text-gray-600">{tt("対象月", "Month")}</label>
        <select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {monthOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-4 bg-blue-50 border border-blue-100 rounded-2xl px-4 py-2.5">
          <p className="text-xs text-blue-500">{tt(`対象件数 ${grandTotalLessons}件`, `${grandTotalLessons} lessons`)}</p>
          <p className="text-sm font-bold text-blue-700">{tt("歩合合計", "Total commission")} {yen(grandTotalCommission)}</p>
        </div>
      </div>

      {groups.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-16">{tt("この月の対象レッスンはありません", "No lessons this month")}</p>
      )}

      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.memberId} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-gray-50 border-b border-gray-200">
              <MemberLabel name={group.memberName} avatarUrl={group.avatarUrl} size="sm" textClassName="text-sm font-bold text-gray-900" />
              <div className="text-right flex-shrink-0">
                <p className="text-xs text-gray-400">{tt(`${group.rows.length}件・売上${yen(group.feeTotal)}`, `${group.rows.length} lessons · sales ${yen(group.feeTotal)}`)}</p>
                <p className="text-base font-bold text-blue-600">{tt("歩合合計", "Total commission")} {yen(group.commissionTotal)}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100">
                    <th className="text-left py-2 px-3 font-medium whitespace-nowrap">{tt("日付", "Date")}</th>
                    <th className="text-left py-2 px-3 font-medium whitespace-nowrap">{tt("顧客", "Client")}</th>
                    <th className="text-left py-2 px-3 font-medium whitespace-nowrap">{tt("コース・内訳", "Course / details")}</th>
                    <th className="text-left py-2 px-3 font-medium whitespace-nowrap">{tt("場所", "Location")}</th>
                    <th className="text-right py-2 px-3 font-medium whitespace-nowrap">{tt("単価", "Price")}</th>
                    <th className="text-right py-2 px-3 font-medium whitespace-nowrap">{tt("歩合率", "Rate")}</th>
                    <th className="text-right py-2 px-3 font-medium whitespace-nowrap">{tt("歩合額", "Commission")}</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row) => (
                    <tr key={row.lessonId} className="border-b border-gray-50 last:border-0 align-top">
                      <td className="py-2 px-3 text-gray-500 whitespace-nowrap">{formatDate(row.scheduledAt, lang)}</td>
                      <td className="py-2 px-3 text-gray-700">
                        {row.customerName}
                        <span className={cn(
                          "ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium",
                          row.customerType === "法人" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"
                        )}>
                          {lang === "en" ? CUSTOMER_TYPE_EN[row.customerType] ?? row.customerType : row.customerType}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-gray-600">
                        <p className="font-medium text-gray-700 flex items-center gap-1.5">
                          {courseLabel(row.course, lang) || "—"}
                          {row.sameDayCancel && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 whitespace-nowrap">
                              {tt("当日キャンセル", "Late cancel")}
                            </span>
                          )}
                        </p>
                        {row.planNote && <p className="text-gray-400 mt-0.5">{row.planNote}</p>}
                        {row.sessionPassNote && <p className="text-gray-400 mt-0.5">{row.sessionPassNote}</p>}
                      </td>
                      <td className="py-2 px-3 text-gray-500">
                        {row.rentalGymNote && (
                          <p className="flex items-center gap-1 whitespace-nowrap"><MapPin size={11} className="text-gray-400 flex-shrink-0" />{row.rentalGymNote}</p>
                        )}
                        {row.storeNote && (
                          <p className="flex items-center gap-1 whitespace-nowrap mt-0.5"><Building2 size={11} className="text-gray-400 flex-shrink-0" />{row.storeNote}</p>
                        )}
                        {row.fctStoreNote && (
                          <p className="flex items-center gap-1 whitespace-nowrap mt-0.5"><Building2 size={11} className="text-gray-400 flex-shrink-0" />{row.fctStoreNote}</p>
                        )}
                        {row.avenirStoreNote && (
                          <p className="flex items-center gap-1 whitespace-nowrap mt-0.5"><Building2 size={11} className="text-gray-400 flex-shrink-0" />{row.avenirStoreNote}</p>
                        )}
                        {!row.rentalGymNote && !row.storeNote && !row.fctStoreNote && !row.avenirStoreNote && "—"}
                      </td>
                      <td className="py-2 px-3 text-right text-gray-600 whitespace-nowrap">{yen(row.fee)}</td>
                      <td className="py-2 px-3 text-right text-gray-500 whitespace-nowrap">{row.fixedPay ? tt("固定", "Fixed") : `${row.ratePercent}%`}</td>
                      <td className="py-2 px-3 text-right font-semibold text-blue-600 whitespace-nowrap">{yen(row.commission)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="pt-2 px-3 text-right text-xs font-bold text-gray-700">{tt("小計", "Subtotal")}</td>
                    <td className="pt-2 px-3 text-right text-xs font-bold text-gray-700 whitespace-nowrap">{yen(group.feeTotal)}</td>
                    <td></td>
                    <td className="pt-2 px-3 text-right text-sm font-bold text-blue-600 whitespace-nowrap">{yen(group.commissionTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
