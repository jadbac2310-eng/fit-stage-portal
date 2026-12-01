"use client";

import { useState } from "react";
import { Sparkles, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { tabsWrap, tabButton } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import type { CompanyStats } from "@/lib/company-stats";
import { Delta } from "@/components/ui/delta";
import { makeT, type Lang } from "@/lib/i18n";

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * 「今月のFIT STAGE」（2026-11-09 に「FIT STAGE のいま」から改名）。全員が見る。
 *
 * 出すのは本数・人数・率だけ。売上は伸び率(%)だけで、金額は出さない。
 * ここに渡ってくる CompanyStats にそもそも円の数字が入っていないので、
 * ブラウザに送られるデータにも金額は乗らない。
 *
 * 個人名の出る順位は出さない。下位になった人のやる気が確実に下がるため。
 *
 * 2026-12-01 尚樹「先月も見たい」：見出しの下の「今月｜先月」で切り替える（先月は1日〜月末まるごと、比べる相手は先々月まるごと）。
 * 月はじめは今月の数字がほとんど0なので。切り替えは画面の中だけ（両方の数字を最初から渡している。金額は入っていない）。
 */
/** 棒グラフの高さ（px）。CSSクラスではなく数で持つ（棒の高さを px で計算するため） */
const BAR_AREA = 64;

export function CompanyCard({ stats, lang = "ja" }: { stats: CompanyStats; lang?: Lang }) {
  const s = stats;
  const t = makeT(lang);
  const monthLabel = (m: { month: string; label: string }) => (lang === "en" ? MONTH_EN[Number(m.month.slice(5, 7)) - 1] ?? m.label : m.label);
  const max = Math.max(...s.monthlyCounts.map((m) => m.count), 1);
  const remaining = s.nextMilestone ? s.nextMilestone - s.totalLessons : 0;
  const [view, setView] = useState<"this" | "last">("this");
  const L = s.lastMonth;
  const lastNum = Number(L.month.slice(5, 7));
  const lastName = lang === "en" ? MONTH_EN[lastNum - 1] : `${lastNum}月`;
  // 今月と先月で、出す数字と添える言葉だけを入れ替える（並びは同じ）
  const v = view === "this"
    ? {
        lessons: s.monthLessons, prevLessons: s.lastMonthLessons,
        prevLessonsText: t(`先月の同じ日まで ${s.lastMonthLessons}本`, `Same day last month: ${s.lastMonthLessons}`),
        lessonsNote: t("今月、実施したレッスン（体験も含む）", "Sessions done this month (trials included)"),
        joinedLabel: t("今月入会", "New this month"), joined: s.joined, joinedNames: s.joinedNames, prevJoined: s.lastJoined,
        prevJoinedText: t(`今月入会は先月の同じ日まで ${s.lastJoined}名`, `New by same day last month: ${s.lastJoined}`),
        trialBooked: s.trialBooked, trialHeld: s.trialHeld, trialContracted: s.trialContracted, trialRate: s.trialRate,
        bookedNote: t("予約は今月分（これから受ける分も含む）", "Booked = this month, including upcoming"),
        growth: s.revenueGrowth, growthText: t("売上は先月の今日と比べて", "Sales vs. same day last month"),
        yoy: s.revenueGrowthYoY,
      }
    : {
        lessons: L.lessons, prevLessons: L.prevLessons,
        prevLessonsText: t(`その前の月 ${L.prevLessons}本`, `Month before: ${L.prevLessons}`),
        lessonsNote: t(`${lastName}に実施したレッスン（体験も含む・月末まで）`, `Sessions done in ${lastName} (trials included)`),
        joinedLabel: t(`${lastName}入会`, `New in ${lastName}`), joined: L.joined, joinedNames: L.joinedNames, prevJoined: L.prevJoined,
        prevJoinedText: t(`その前の月は ${L.prevJoined}名`, `Month before: ${L.prevJoined}`),
        trialBooked: L.trialBooked, trialHeld: L.trialHeld, trialContracted: L.trialContracted, trialRate: L.trialRate,
        bookedNote: t(`予約は${lastName}分（キャンセル以外）`, `Booked = ${lastName}, excluding cancellations`),
        growth: L.revenueGrowth, growthText: t("売上はその前の月と比べて", "Sales vs. month before"),
        yoy: L.revenueGrowthYoY,
      };

  return (
    <SectionBox title={view === "this" ? t("今月のFIT STAGE", "FIT STAGE this month") : t(`先月のFIT STAGE（${lastName}）`, `FIT STAGE last month (${lastName})`)} padded>
      <div className={cn(tabsWrap, "mb-3 w-fit")}>
        {(["this", "last"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setView(k)} className={tabButton(view === k, "sm")}>
            {k === "this" ? t("今月", "This month") : t(`先月（${lastName}）`, `Last month (${lastName})`)}
          </button>
        ))}
      </div>

      {/* 今月の数字を「レッスン・お客さま・体験」の3行に分ける（2026-11-13）。
          前は 完了レッスン／新規（顧客マスタへの登録）／在籍中 を横に並べ、体験・成約は下の方に別に出していたので、
          「新規2名なのに体験1件？」と食い違って見えていた。言葉の意味を行ごとに添える。 */}
      <div className="divide-y divide-gray-100">
        <Row label={t("レッスン", "Sessions")} note={v.lessonsNote}>
          <Big n={v.lessons} unit={t("本", "")} />
          <Delta now={v.lessons} prev={v.prevLessons} goodWhenUp className="ml-1 text-[11px]" />
          {v.prevLessons > 0 && <span className="ml-2 text-[11px] text-gray-400">{v.prevLessonsText}</span>}
        </Row>

        <Row label={t("お客さま", "Clients")} note={t("入会＝初めて回数券を買った人・体験で成約した人", "New = first session pass bought, or signed up after a trial")}>
          <span className="text-[11px] text-gray-500 mr-1">{t("在籍中", "Active")}</span><Big n={s.activeCustomers} unit={t("名", "")} />
          <span className="mx-2 text-gray-300">／</span>
          <span className="text-[11px] text-gray-500 mr-1">{v.joinedLabel}</span><Big n={v.joined} unit={t("名", "")} />
          {v.prevJoined > 0 && <span className="basis-full mt-0.5 text-[11px] text-gray-400">{v.prevJoinedText}</span>}
          {v.joinedNames.length > 0 && (
            <span className="basis-full mt-1.5 flex flex-wrap gap-1">
              {v.joinedNames.map((name) => (
                <span key={name} className="border border-gold-200 bg-gold-50 px-2 py-0.5 text-[11px] font-bold text-gray-800">{name}</span>
              ))}
              {v.joined > v.joinedNames.length && (
                <span className="bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">{t(`ほか${v.joined - v.joinedNames.length}名`, `+${v.joined - v.joinedNames.length} more`)}</span>
              )}
            </span>
          )}
        </Row>

        <Row label={t("体験", "Trials")} note={v.bookedNote}>
          <Step label={t("予約", "Booked")} n={v.trialBooked} unit={t("件", "")} />
          <span className="mx-1.5 text-gray-300">→</span>
          <Step label={t("実施", "Done")} n={v.trialHeld} unit={t("件", "")} />
          <span className="mx-1.5 text-gray-300">→</span>
          <Step label={t("成約", "Signed")} n={v.trialContracted} strong unit={t("件", "")} />
          {v.trialRate != null && <span className="basis-full mt-0.5 text-[11px] text-gray-500">{t("実施したうちの成約率", "Close rate")} {v.trialRate}%</span>}
        </Row>
      </div>

      {/* 売上の伸び（％のみ。金額は出さない） */}
      {(v.growth != null || v.yoy != null) && (
        <div className="mt-3 border-t border-gray-100 pt-3 flex items-center gap-4">
          <TrendingUp size={14} className="text-emerald-600 flex-shrink-0" />
          <div className="flex-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            {v.growth != null && (
              <p className="text-[11px] text-gray-500">
                {v.growthText}
                <span className={v.growth >= 0 ? "ml-1 text-sm font-bold text-emerald-600" : "ml-1 text-sm font-bold text-gray-500"}>
                  {v.growth > 0 ? "+" : ""}{v.growth}%
                </span>
              </p>
            )}
            {v.yoy != null && (
              <p className="text-[11px] text-gray-500">
                {t("去年の同じ月とくらべて", "vs. same month last year")}
                <span className={v.yoy >= 0 ? "ml-1 text-sm font-bold text-emerald-600" : "ml-1 text-sm font-bold text-gray-500"}>
                  {v.yoy > 0 ? "+" : ""}{v.yoy}%
                </span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* 12か月の本数（グラフ用のライブラリは使わない。読み込みを重くしないため） */}
      <div className="mt-3 border-t border-gray-100 pt-3">
        <p className="text-[11px] font-semibold text-gray-500 mb-1.5">{t("この1年のレッスン本数", "Sessions over the past year")}</p>
        {/* 棒の高さは px で指定する。
            % にすると、親の高さが決まっていないときに 0 になって何も出ない
            （棒を月名と同じ箱に入れていたため、実際それでグラフが真っ白になっていた）。
            棒と月名は別の行に分けて、棒の行だけ高さを固定する。 */}
        <div className="flex items-end gap-1" style={{ height: BAR_AREA }}>
          {s.monthlyCounts.map((m, i) => (
            <div
              key={m.month}
              title={`${monthLabel(m)} ${m.count}${t("本", "")}`}
              className={[
                "flex-1 rounded-t",
                i === s.monthlyCounts.length - 1 ? "bg-gold-500" : m.count > 0 ? "bg-blue-200" : "bg-gray-100",
              ].join(" ")}
              style={{ height: m.count > 0 ? Math.max(Math.round((m.count / max) * BAR_AREA), 3) : 2 }}
            />
          ))}
        </div>
        <div className="flex gap-1 mt-1">
          {s.monthlyCounts.map((m) => (
            <span key={m.month} className="flex-1 text-center text-[9px] text-gray-400">{monthLabel(m)}</span>
          ))}
        </div>
      </div>

      {/* 通算の節目 */}
      <div className="mt-3 border-t border-gray-100 pt-3 space-y-1">
        <p className="text-[11px] text-gray-500 flex items-center gap-1">
          <Sparkles size={11} className="text-amber-500 flex-shrink-0" />
          {t("これまでに届けたレッスン", "Sessions delivered so far")}
          <span className="mx-0.5 text-sm font-bold text-gray-900 tabular-nums">{s.totalLessons.toLocaleString("ja-JP")}</span>{t("本", "")}
          {s.nextMilestone && remaining > 0 && (
            <span className="text-gray-400">{t(`・あと${remaining.toLocaleString("ja-JP")}本で${s.nextMilestone.toLocaleString("ja-JP")}本`, ` · ${remaining.toLocaleString("en-US")} to go until ${s.nextMilestone.toLocaleString("en-US")}`)}</span>
          )}
        </p>
      </div>
    </SectionBox>
  );
}

/** 1行：左に見出し、右に数字。下に言葉の意味を小さく添える */
function Row({ label, note, children }: { label: string; note: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-2.5 first:pt-0">
      <p className="w-14 flex-shrink-0 pt-1 text-[11px] font-bold text-gray-700 flex items-start gap-1">
        <span aria-hidden className="mt-1 w-1.5 h-1.5 bg-[var(--portal-gold)] flex-shrink-0" />{label}
      </p>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline">{children}</div>
        <p className="mt-0.5 text-[10px] text-gray-400">{note}</p>
      </div>
    </div>
  );
}

function Big({ n, unit }: { n: number; unit: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-lg font-bold text-gray-900 tabular-nums">{n}</span>
      <span className="text-xs text-gray-400 ml-0.5">{unit}</span>
    </span>
  );
}

function Step({ label, n, strong, unit = "件" }: { label: string; n: number; strong?: boolean; unit?: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-[11px] text-gray-500 mr-0.5">{label}</span>
      <span className={strong ? "text-lg font-bold text-gray-900 tabular-nums" : "text-base font-bold text-gray-800 tabular-nums"}>{n}</span>
      <span className="text-xs text-gray-400 ml-0.5">{unit}</span>
    </span>
  );
}
