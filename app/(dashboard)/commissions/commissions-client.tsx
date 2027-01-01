"use client";

import type { RoleContext } from "@/lib/commission-roles";
import { isNewRulesDate } from "@/lib/commission-roles";
import { GLOBAL_LEAD_MEMBER_ID } from "@/lib/commissions-types";
import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, TrendingUp, Users, Award, Percent, ChevronRight, ListChecks, FileText, Clock, AlertTriangle, Wallet } from "lucide-react";
import { MemberLabel } from "@/components/ui/member-label";
import type { Customer } from "@/lib/customers-types";
import type { Lesson } from "@/lib/lessons-types";
import type { TrialLesson } from "@/lib/trial-lessons-types";
import type { SessionPass } from "@/lib/session-passes-types";
import type { CustomerPlanRecord } from "@/lib/customer-plans-types";
import type { HourlyTask } from "@/lib/hourly-tasks-types";
import {
  buildTrainerEntries,
  buildSalesEntries,
  buildHourlyEntries,
  type TrainerEntry,
  type SalesEntry,
  type HourlyEntry,
  type CommissionContext,
} from "@/lib/commissions";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { cn } from "@/lib/cn";
import { FCT_DEFAULT_RATE } from "@/lib/fct-types";
import type { CommissionAdjustment } from "@/lib/commission-adjustments-types";
import { payDayNotice } from "@/lib/commission-pay-date";
import { PageTitle, tabsWrap, tabButton } from "@/components/ui/page-title";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, courseLabel, type Lang } from "@/lib/i18n";

// ─── 月選択肢生成（直近12か月） ─────────────────────────
function getMonthOptions(lang: Lang): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = lang === "en"
      ? d.toLocaleDateString("en-US", { year: "numeric", month: "long" })
      : `${d.getFullYear()}年${d.getMonth() + 1}月`;
    options.push({ value, label });
  }
  return options;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function yen(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

// ─── アコーディオン行 ────────────────────────────────────
function SectionCard({
  name,
  avatarUrl,
  total,
  subtitle,
  children,
}: {
  name:       string;
  avatarUrl?: string;
  total:      number;
  subtitle?:  React.ReactNode;
  children:   React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition text-left"
      >
        <div className="flex-1 min-w-0">
          <MemberLabel name={name} avatarUrl={avatarUrl} size="sm" textClassName="text-sm font-bold text-gray-900" />
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        <p className="text-base font-bold text-blue-600 mr-1">{yen(total)}</p>
        {open ? <ChevronUp size={16} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={16} className="text-gray-400 flex-shrink-0" />}
      </button>
      {open && (
        <div className="border-t border-gray-100 px-4 pb-4 pt-3">
          {children}
        </div>
      )}
    </div>
  );
}

// ─── トレーナータブ ──────────────────────────────────────
function TrainerTab({ entries, isAdmin, avatarOf }: { entries: TrainerEntry[]; isAdmin: boolean; avatarOf?: (id: string) => string | undefined }) {
  const lang = useLang();
  const tt = makeT(lang);
  if (entries.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-10">{tt("この月の完了レッスンはありません", "No finished lessons this month")}</p>;
  }

  const grandTotal = entries.reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs text-gray-500">{tt(`${entries.length}名`, `${entries.length} ${entries.length === 1 ? "person" : "people"}`)}</p>
        <p className="text-sm font-bold text-gray-700">{tt("合計", "Total")} {yen(grandTotal)}</p>
      </div>
      {entries.map((entry) => (
        <SectionCard key={entry.memberId} name={entry.memberName} avatarUrl={avatarOf?.(entry.memberId)} total={entry.total}>
          {entry.memberId === GLOBAL_LEAD_MEMBER_ID && entry.lessons.some((l) => isNewRulesDate(l.scheduledAt)) && (
            <p className="mb-3 rounded-lg bg-gold-50 px-3 py-2 text-[11px] leading-relaxed text-gray-600">
              {tt("ここは担当した報酬だけです。別に付くグローバル担当の5%などは、となりの「営業」のタブに出ます。", "This tab shows your session pay only. The extra Global lead 5% (or more) is in the Sales tab.")}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-gray-100">
                  <th className="text-left py-1.5 pr-3 font-medium">{tt("顧客", "Client")}</th>
                  <th className="text-left py-1.5 pr-3 font-medium">{tt("コース", "Course")}</th>
                  <th className="text-left py-1.5 pr-3 font-medium">{tt("日付", "Date")}</th>
                  {isAdmin && <th className="text-right py-1.5 pr-3 font-medium">{tt("単価", "Price")}</th>}
                  <th className="text-right py-1.5 font-medium">{tt("歩合", "Pay")}</th>
                </tr>
              </thead>
              <tbody>
                {entry.lessons.map((l) => (
                  <tr key={l.lessonId} className="border-b border-gray-50 last:border-0">
                    <td className="py-1.5 pr-3 text-gray-700">{l.customerName}</td>
                    <td className="py-1.5 pr-3 text-gray-600">{courseLabel(l.course, lang) || "—"}</td>
                    <td className="py-1.5 pr-3 text-gray-500">{formatDate(l.scheduledAt)}</td>
                    {isAdmin && <td className="py-1.5 pr-3 text-right text-gray-600">{yen(l.fee)}</td>}
                    <td className="py-1.5 text-right font-semibold text-blue-600">{yen(l.commission)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={isAdmin ? 4 : 3} className="pt-2 text-right text-xs font-bold text-gray-700">{tt("小計", "Subtotal")}</td>
                  <td className="pt-2 text-right text-sm font-bold text-blue-600">{yen(entry.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </SectionCard>
      ))}
    </div>
  );
}

// ─── 営業タブ ─────────────────────────────────────────────
function SalesTab({ entries, isAdmin, avatarOf }: { entries: SalesEntry[]; isAdmin: boolean; avatarOf?: (id: string) => string | undefined }) {
  const lang = useLang();
  const tt = makeT(lang);
  if (entries.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-10">{tt("この月の歩合・ボーナスはありません", "No commission or bonus this month")}</p>;
  }

  const grandTotal = entries.reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs text-gray-500">{tt(`${entries.length}名`, `${entries.length} ${entries.length === 1 ? "person" : "people"}`)}</p>
        <p className="text-sm font-bold text-gray-700">{tt("合計", "Total")} {yen(grandTotal)}</p>
      </div>
      {entries.map((entry) => (
        <SectionCard
          key={entry.memberId}
          name={entry.memberName}
          avatarUrl={avatarOf?.(entry.memberId)}
          total={entry.total}
          subtitle={tt(`レッスン ${yen(entry.lessonTotal)} ＋ ボーナス ${yen(entry.bonusTotal)}`, `Lessons ${yen(entry.lessonTotal)} + bonus ${yen(entry.bonusTotal)}`)}
        >
          {/* 統括（サム）：5%がどこに出るかの説明（2027-01-01） */}
          {entry.memberId === GLOBAL_LEAD_MEMBER_ID && entry.lessons.some((l) => l.kind === "allowance") && (
            <p className="mb-3 rounded-lg bg-gold-50 px-3 py-2 text-[11px] leading-relaxed text-gray-600">
              {tt(
                "「グローバル担当」の行は、担当した報酬とは別に付く5%などの手当です。本人の担当が月4本に届かない月は付きません（今月は、予定のレッスンも数えた見込みです）。",
                "“Global lead” rows are the extra 5% (or more), paid on top of your own session pay in the trainer tab. It needs at least 4 of your own sessions a month; for the current month, booked sessions are counted too, so this is an estimate.",
              )}
            </p>
          )}
          {/* レッスン歩合 */}
          {entry.lessons.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-bold text-gray-500 mb-2 flex items-center gap-1">
                <TrendingUp size={11} /> {tt("レッスン歩合", "Lesson commission")}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-100">
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("顧客", "Client")}</th>
                      <th className="text-left py-1.5 pr-2 font-medium">{tt("区分", "Type")}</th>
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("コース", "Course")}</th>
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("日付", "Date")}</th>
                      {isAdmin && <th className="text-right py-1.5 pr-3 font-medium">{tt("単価", "Price")}</th>}
                      <th className="text-right py-1.5 font-medium">{tt("歩合", "Pay")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entry.lessons.map((l) => (
                      <tr key={l.lessonId} className="border-b border-gray-50 last:border-0">
                        <td className="py-1.5 pr-3 text-gray-700">{l.customerName}</td>
                        <td className="py-1.5 pr-2">
                          <span className={cn(
                            "px-1.5 py-0.5 rounded-full text-[10px] font-medium",
                            l.kind === "lead" || l.kind === "acquirer" || l.kind === "coordinator" || l.kind === "allowance"
                              ? "bg-gold-50 text-gold-600"
                              : l.customerType === "corporate"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-gray-100 text-gray-600"
                          )}>
                            {l.kind === "lead" || l.kind === "allowance"
                              ? tt("グローバル担当", "Global lead")
                              : l.kind === "acquirer"
                              ? tt("獲得者", "Acquirer")
                              : l.kind === "coordinator"
                              ? tt("お客さま担当", "Client manager")
                              : l.customerType === "corporate" ? tt("法人", "Company") : tt("個人", "Personal")}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 text-gray-600">{courseLabel(l.course, lang) || "—"}</td>
                        <td className="py-1.5 pr-3 text-gray-500">{formatDate(l.scheduledAt)}</td>
                        {isAdmin && <td className="py-1.5 pr-3 text-right text-gray-600">{yen(l.fee)}</td>}
                        <td className="py-1.5 text-right font-semibold text-blue-600">
                          {yen(l.commission)}
                          {isAdmin && (
                            <span className="text-gray-400 font-normal ml-1">
                              ({l.kind === "allowance" ? tt("月の手当", "Monthly allowance") : l.rate != null ? `${l.rate}%` : l.kind === "lead" ? "5%" : l.customerType === "corporate" ? "12%" : "10%"}{l.base != null && ` × ${yen(l.base)}`})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={isAdmin ? 5 : 4} className="pt-2 text-right text-xs font-bold text-gray-700">{tt("小計", "Subtotal")}</td>
                      <td className="pt-2 text-right text-sm font-bold text-blue-600">{yen(entry.lessonTotal)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 成約ボーナス */}
          {entry.bonuses.length > 0 && (
            <div>
              <p className="text-xs font-bold text-gray-500 mb-2 flex items-center gap-1">
                <Award size={11} /> {tt("成約ボーナス", "Sign-up bonus")}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400 border-b border-gray-100">
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("顧客", "Client")}</th>
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("区分", "Type")}</th>
                      <th className="text-left py-1.5 pr-3 font-medium">{tt("成約日", "Date")}</th>
                      <th className="text-right py-1.5 font-medium">{tt("ボーナス", "Bonus")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entry.bonuses.map((b) => (
                      <tr key={b.trialId} className="border-b border-gray-50 last:border-0">
                        <td className="py-1.5 pr-3 text-gray-700">{b.customerName}</td>
                        <td className="py-1.5 pr-3">
                          <span className={cn(
                            "px-1.5 py-0.5 rounded-full text-[10px] font-medium",
                            b.customerType === "corporate"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-gray-100 text-gray-600"
                          )}>
                            {b.customerType === "corporate" ? tt("法人", "Company") : tt("個人", "Personal")}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 text-gray-500">{formatDate(b.scheduledAt)}</td>
                        <td className="py-1.5 text-right font-semibold text-green-600">{yen(b.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} className="pt-2 text-right text-xs font-bold text-gray-700">{tt("小計", "Subtotal")}</td>
                      <td className="pt-2 text-right text-sm font-bold text-green-600">{yen(entry.bonusTotal)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </SectionCard>
      ))}
    </div>
  );
}

// ─── 業務（時給）タブ ─────────────────────────────────────
function HourlyTaskTable({ rows, muted }: { rows: HourlyEntry["tasks"]; muted?: boolean }) {
  const lang = useLang();
  const tt = makeT(lang);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-gray-400 border-b border-gray-100">
            <th className="text-left py-1.5 pr-3 font-medium">{tt("業務内容", "Work")}</th>
            <th className="text-left py-1.5 pr-3 font-medium">{tt("日付", "Date")}</th>
            <th className="text-right py-1.5 pr-3 font-medium">{tt("時間", "Hours")}</th>
            <th className="text-right py-1.5 pr-3 font-medium">{tt("時給", "Rate")}</th>
            <th className="text-right py-1.5 font-medium">{tt("金額", "Amount")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.taskId} className="border-b border-gray-50 last:border-0">
              <td className="py-1.5 pr-3 text-gray-700">{t.title}</td>
              <td className="py-1.5 pr-3 text-gray-500">{formatDate(t.scheduledAt)}</td>
              <td className="py-1.5 pr-3 text-right text-gray-600">{t.hours}h</td>
              <td className="py-1.5 pr-3 text-right text-gray-600">{yen(t.hourlyRate)}</td>
              <td className={cn("py-1.5 text-right font-semibold", muted ? "text-amber-600" : "text-blue-600")}>
                {yen(t.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HourlyTab({ entries, isAdmin, avatarOf }: { entries: HourlyEntry[]; isAdmin: boolean; avatarOf?: (id: string) => string | undefined }) {
  const lang = useLang();
  const tt = makeT(lang);
  if (entries.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-10">{tt("この月の業務はありません", "No hourly work this month")}</p>;
  }

  const grandTotal = entries.reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs text-gray-500">{tt(`${entries.length}名`, `${entries.length} ${entries.length === 1 ? "person" : "people"}`)}</p>
        <p className="text-sm font-bold text-gray-700">{tt("合計", "Total")} {yen(grandTotal)}</p>
      </div>
      {entries.map((entry) => (
        <SectionCard
          key={entry.memberId}
          name={entry.memberName}
          avatarUrl={avatarOf?.(entry.memberId)}
          total={entry.total}
          subtitle={
            entry.pending.length > 0
              ? tt(`完了 ${entry.tasks.length}件 ／ 未完了 ${entry.pending.length}件（${yen(entry.pendingTotal)}）`, `${entry.tasks.length} done / ${entry.pending.length} not done (${yen(entry.pendingTotal)})`)
              : tt(`完了 ${entry.tasks.length}件`, `${entry.tasks.length} done`)
          }
        >
          {entry.tasks.length > 0 && (
            <div className={entry.pending.length > 0 ? "mb-4" : undefined}>
              <p className="text-xs font-bold text-gray-500 mb-2 flex items-center gap-1">
                <Clock size={11} /> {tt("完了した業務", "Finished work")}
              </p>
              <HourlyTaskTable rows={entry.tasks} />
              <p className="pt-2 text-right text-sm font-bold text-blue-600">{tt("小計", "Subtotal")} {yen(entry.total)}</p>
            </div>
          )}

          {/* 「予定」のままの業務。支払い対象外なので、完了にし忘れに気付けるよう並べて出す */}
          {entry.pending.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
              <p className="text-xs font-bold text-amber-700 mb-2 flex items-center gap-1">
                <AlertTriangle size={11} /> {tt("まだ「予定」のままの業務", "Work still marked \"Scheduled\"")}
              </p>
              <HourlyTaskTable rows={entry.pending} muted />
              <p className="pt-2 text-right text-sm font-bold text-amber-600">{tt("対象外", "Not paid")} {yen(entry.pendingTotal)}</p>
              <p className="text-[11px] text-amber-600 mt-1.5 leading-relaxed">
                {isAdmin
                  ? tt("「完了」にすると支払い対象に入ります。スケジュールから変更してください。", "Mark it Done in the schedule to include it in pay.")
                  : tt("実施済みであれば、管理者に「完了」への変更を依頼してください。", "If you did it, ask an admin to mark it Done.")}
              </p>
            </div>
          )}
        </SectionCard>
      ))}
    </div>
  );
}

// ─── 管理者向けリンク（歩合率設定・月次明細） ─────────────
function AdminLinks() {
  const tt = makeT(useLang());
  return (
    <div className="mb-4 space-y-2">
      <Link
        href="/commissions/details"
        className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 px-4 py-3 hover:border-blue-300 hover:shadow-sm transition group"
      >
        <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <ListChecks size={17} className="text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{tt("月次レッスン明細", "Monthly lesson details")}</p>
          <p className="text-xs text-gray-500 mt-0.5">{tt("1件ごとの歩合を確認して支払い額を検算", "Check the commission per lesson and verify pay")}</p>
        </div>
        <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
      </Link>
      <Link
        href="/commissions/statement"
        className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 px-4 py-3 hover:border-blue-300 hover:shadow-sm transition group"
      >
        <div className="w-9 h-9 bg-violet-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <FileText size={17} className="text-violet-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{tt("コミッション明細", "Commission statement")}</p>
          <p className="text-xs text-gray-500 mt-0.5">{tt("給料の支払い用に明細を発行（単価・歩合率は非表示）", "Issue pay statements (prices and rates hidden)")}</p>
        </div>
        <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
      </Link>
      <Link
        href="/commissions/adjustments"
        className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 px-4 py-3 hover:border-blue-300 hover:shadow-sm transition group"
      >
        <div className="w-9 h-9 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <Wallet size={17} className="text-indigo-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{tt("前払い・差し引き", "Advance / deduction")}</p>
          <p className="text-xs text-gray-500 mt-0.5">{tt("先に渡したお金を、あとのコミッションから引く", "Deduct advances from later commission")}</p>
        </div>
        <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
      </Link>
      <Link
        href="/commissions/rates"
        className="flex items-center gap-3 bg-white rounded-2xl border border-gray-200 px-4 py-3 hover:border-blue-300 hover:shadow-sm transition group"
      >
        <div className="w-9 h-9 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <Percent size={17} className="text-blue-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{tt("歩合率設定", "Commission rates")}</p>
          <p className="text-xs text-gray-500 mt-0.5">{tt("担当者×顧客ごとの歩合率を設定（未設定は50%）", "Set rates per staff × client (default 50%)")}</p>
        </div>
        <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
      </Link>
    </div>
  );
}

// ─── メインコンポーネント ─────────────────────────────────
export function CommissionsClient({
  customers,
  lessons,
  trialLessons,
  completedTrialLessons,
  sessionPasses,
  customerPlans,
  hourlyTasks,
  lessonFees,
  sessionPassPriceMap,
  members,
  trainerRates,
  fctStores,
  adjustments,
  roles,
  leadPlannedOwn,
  isAdmin,
  currentMemberId,
}: {
  customers:    Customer[];
  lessons:      Lesson[];
  trialLessons: TrialLesson[];
  completedTrialLessons?: TrialLesson[];
  sessionPasses: SessionPass[];
  customerPlans: CustomerPlanRecord[];
  hourlyTasks?: HourlyTask[];
  lessonFees?:  Record<string, number>;
  sessionPassPriceMap?: Record<number, Record<number, number>>;
  members:      { id: string; name: string; avatarUrl?: string; isOwner?: boolean; commissionPayDay?: number; trainingPay?: number; trainingFrom?: string; trainingUntil?: string; rate?: number }[];
  trainerRates?: { memberId: string; customerId: string; rate: number }[];
  /** FCT店舗の歩合率（FCT経由のお客さまの売上計算に使う） */
  fctStores?:   { id: string; rate?: number }[];
  /** 前払いの差し引き・立替の精算。ページ側で見てよい人のぶんに絞り込み済み */
  adjustments?: CommissionAdjustment[];
  /** 2027年1月からの報酬（獲得者・調整担当・割合）。ページ側で見てよい分に絞り込み済み */
  roles?:       RoleContext;
  /** 統括本人の今月の予定の本数（グローバル手当の「月4本」を途中で見るため） */
  leadPlannedOwn?: Record<string, number>;
  isAdmin:      boolean;
  currentMemberId?: string;
}) {
  const lang = useLang();
  const tt = makeT(lang);
  const monthOptions = useMemo(() => getMonthOptions(lang), [lang]);
  const [month,    setMonth]    = useState(currentMonth);
  const [activeTab, setActiveTab] = useState<"trainer" | "sales" | "hourly">("trainer");

  // FCT経由のお客さまの売上は「単価の税抜 × 店舗の歩合率」で出すので、歩合率を渡す
  const fctRates = useMemo(
    () => (fctStores ?? []).map((f) => ({ id: f.id, rate: f.rate ?? FCT_DEFAULT_RATE })),
    [fctStores],
  );

  // 段階単価（まとめた人数の合計で単価が変わる契約）。請求書と同じ単価で歩合を出すため
  const tieredPrices = useMemo(() => tieredLessonPricesAll({ customers, lessons }), [customers, lessons]);

  const ctx = useMemo((): CommissionContext => (
    { customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctStores: fctRates, tieredPrices, roles, leadPlannedOwn }
  ), [customers, sessionPasses, customerPlans, members, trainerRates, lessonFees, sessionPassPriceMap, fctRates, tieredPrices, roles, leadPlannedOwn]);

  // 選択月のトレーナー集計（管理者は全員、それ以外は自分の分のみ）
  const trainerEntries = useMemo((): TrainerEntry[] => {
    const all = buildTrainerEntries(lessons, completedTrialLessons ?? [], month, ctx);
    return isAdmin ? all : all.filter((e) => e.memberId === currentMemberId);
  }, [lessons, completedTrialLessons, month, ctx, isAdmin, currentMemberId]);

  // 選択月の営業集計（管理者は全員、それ以外は自分の分のみ）
  const salesEntries = useMemo((): SalesEntry[] => {
    const all = buildSalesEntries(lessons, trialLessons, month, ctx, completedTrialLessons ?? []);
    return isAdmin ? all : all.filter((e) => e.memberId === currentMemberId);
  }, [lessons, trialLessons, month, ctx, isAdmin, currentMemberId]);

  // 選択月の業務集計（ページ側で自分ぶんに絞り込み済み）
  const hourlyEntries = useMemo((): HourlyEntry[] => buildHourlyEntries(hourlyTasks ?? [], month), [hourlyTasks, month]);

  const trainerTotal = trainerEntries.reduce((s, e) => s + e.total, 0);
  const salesTotal   = salesEntries.reduce((s, e) => s + e.total, 0);
  const hourlyTotal  = hourlyEntries.reduce((s, e) => s + e.total, 0);
  const pendingTotal = hourlyEntries.reduce((s, e) => s + e.pendingTotal, 0);
  const pendingCount = hourlyEntries.reduce((s, e) => s + e.pending.length, 0);

  // 支払日は人によって違う（杉元さんは15日、ほかは25日）。
  // 自分の分だけ見ている人には自分の支払日を、管理者には全員ぶん（例外は名前付き）を出す
  const payNotice = useMemo(() => {
    const self = isAdmin ? null : members.find((m) => m.id === currentMemberId) ?? null;
    return payDayNotice(members, self, lang === "en");
  }, [members, isAdmin, currentMemberId, lang]);

  // この月の前払いの差し引き。合計からは引かれるので、タブの数字と食い違う前に知らせる
  const monthAdjustments = useMemo(
    () => (adjustments ?? []).filter((a) => a.month === month),
    [adjustments, month],
  );
  const adjustmentTotal = monthAdjustments.reduce((s, a) => s + a.amount, 0);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      {/* ヘッダー */}
      <PageTitle
        title={tt("歩合管理", "Commission")}
        sub={
          <>
            {isAdmin ? tt("月別のトレーナー・営業歩合を確認できます", "Trainer and sales commission by month") : tt("あなたの月別歩合を確認できます", "Your pay by month")}
          </>
        }
      />

      {/* 管理者向けリンク（月次明細・歩合率設定） */}
      {isAdmin && <AdminLinks />}
      <div className="md:hidden mb-4">
        <h1 className="text-lg font-bold text-gray-900">{tt("歩合管理", "Commission")}</h1>
      </div>

      {/* 月選択 */}
      <div className="flex items-center gap-3 mb-5">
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
        <p className="text-xs text-gray-400">{payNotice}</p>
      </div>

      {/* サマリーカード */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100">
          <p className="text-xs font-semibold text-blue-600 flex items-center gap-1.5 mb-1">
            <Users size={12} /> {tt("トレーナー合計", "Trainer total")}
          </p>
          <p className="text-xl font-bold text-blue-700">{yen(trainerTotal)}</p>
          <p className="text-xs text-blue-400 mt-0.5">{isAdmin ? tt(`${trainerEntries.length}名`, `${trainerEntries.length} people`) : tt("あなたの分", "Yours")}</p>
        </div>
        <div className="bg-green-50 rounded-2xl p-4 border border-green-100">
          <p className="text-xs font-semibold text-green-600 flex items-center gap-1.5 mb-1">
            <TrendingUp size={12} /> {tt("営業合計", "Sales total")}
          </p>
          <p className="text-xl font-bold text-green-700">{yen(salesTotal)}</p>
          <p className="text-xs text-green-400 mt-0.5">{isAdmin ? tt(`${salesEntries.length}名`, `${salesEntries.length} people`) : tt("あなたの分", "Yours")}</p>
        </div>
        {/* 業務は金額が横に長くなりやすいので、2カラムをまたいで1行使う */}
        <div className="col-span-2 bg-amber-50 rounded-2xl p-4 border border-amber-100">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold text-amber-600 flex items-center gap-1.5">
              <Clock size={12} /> {tt("業務合計（時給）", "Hourly work total")}
            </p>
            <p className="text-xl font-bold text-amber-700">{yen(hourlyTotal)}</p>
          </div>
          {pendingCount > 0 && (
            <p className="text-xs text-amber-600 mt-1.5 flex items-start gap-1 leading-relaxed">
              <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
              <span>
                {tt(`まだ「予定」のままの業務が ${pendingCount}件（${yen(pendingTotal)}）あります。完了にしないと支払い対象に入りません。`,
                  `${pendingCount} work item(s) (${yen(pendingTotal)}) are still "Scheduled". They are not paid until marked Done.`)}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* 前払いの差し引き。下のタブの数字には出てこないので、ここで必ず見せる */}
      {monthAdjustments.length > 0 && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-4 mb-5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold text-indigo-600 flex items-center gap-1.5">
              <Wallet size={12} /> {tt("前払い・差し引き", "Advance / deduction")}
            </p>
            <p className={cn("text-xl font-bold", adjustmentTotal < 0 ? "text-red-600" : "text-green-700")}>
              {adjustmentTotal < 0 ? "−" : "＋"}{yen(Math.abs(adjustmentTotal))}
            </p>
          </div>
          <ul className="mt-2 space-y-1">
            {monthAdjustments.map((a) => (
              <li key={a.id} className="text-xs text-indigo-700 flex items-baseline justify-between gap-3">
                <span className="truncate">
                  {isAdmin && a.memberName ? `${a.memberName}・` : ""}{a.label}
                </span>
                <span className="font-semibold tabular-nums flex-shrink-0">
                  {a.amount < 0 ? "−" : "＋"}{yen(Math.abs(a.amount))}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-indigo-500 mt-2 leading-relaxed">
            {tt("総支給額（下のタブの金額）は変わりません。支給日に振り込む額だけが変わります。", "Your total pay (below) stays the same. Only the amount transferred on payday changes.")}
          </p>
          {isAdmin && (
            <Link href="/commissions/adjustments" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 underline mt-1.5">
              {tt("登録・編集する", "Add / edit")} <ChevronRight size={12} />
            </Link>
          )}
        </div>
      )}

      {/* タブ */}
      <div className={cn(tabsWrap, "mb-4")}>
        {(["trainer", "sales", "hourly"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={tabButton(activeTab === tab)}
          >
            {tab === "trainer" ? tt("トレーナー", "Trainer") : tab === "sales" ? tt("営業", "Sales") : tt("業務", "Hourly")}
            {tab === "hourly" && pendingCount > 0 && (
              <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-amber-500 align-middle" />
            )}
          </button>
        ))}
      </div>

      {/* コンテンツ */}
      {activeTab === "trainer" && <TrainerTab entries={trainerEntries} isAdmin={isAdmin} avatarOf={(id) => members.find((m) => m.id === id)?.avatarUrl} />}
      {activeTab === "sales"   && <SalesTab   entries={salesEntries}   isAdmin={isAdmin} avatarOf={(id) => members.find((m) => m.id === id)?.avatarUrl} />}
      {activeTab === "hourly"  && <HourlyTab  entries={hourlyEntries}  isAdmin={isAdmin} avatarOf={(id) => members.find((m) => m.id === id)?.avatarUrl} />}
    </div>
  );
}
