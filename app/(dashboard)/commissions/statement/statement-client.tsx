"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, ChevronRight, AlertTriangle, Wallet } from "lucide-react";
import type { TrainerStatement } from "@/lib/commission-statement";
import { payDateShort } from "@/lib/commission-pay-date";
import { PageTitle } from "@/components/ui/page-title";
import { SendStatementLineButton } from "@/components/commission/send-statement-line-button";
import type { StatementLineState } from "@/lib/commission-statement-line";

/** 「予定」のまま残っている業務の件数・金額（支払い前の確認用） */
export interface PendingHourly {
  count: number;
  total: number;
  names: string[];
}

function yen(n: number) {
  return `¥${n.toLocaleString("ja-JP")}`;
}

function monthOptions(): { value: string; label: string }[] {
  const opts: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    opts.push({ value, label: `${d.getFullYear()}年${d.getMonth() + 1}月` });
  }
  return opts;
}

export function StatementClient({ statements, month, pendingHourly, payDays, lineStates, sentIds }: {
  statements: TrainerStatement[];
  month: string;
  pendingHourly?: PendingHourly;
  /** 担当者id → 支払日（月末じめ翌月のこの日）。人によって違う */
  payDays?: Record<string, number>;
  /** LINE で明細を送れるか（担当者id → ok／noLine／noLogin） */
  lineStates?: Record<string, StatementLineState>;
  /** もう「明細を送った」の印がある担当者の id */
  sentIds?: string[];
}) {
  const router = useRouter();
  const options = useMemo(() => monthOptions(), []);
  const grandTotal = statements.reduce((s, e) => s + e.payable, 0);
  const adjustTotal = statements.reduce((s, e) => s + e.adjustmentTotal, 0);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <PageTitle
        title="コミッション明細"
        sub="トレーナーごとに月次のお支払い明細を発行します（単価・歩合率は表示されません）"
      />

      <div className="flex items-center gap-3 mb-5">
        <label className="text-sm font-semibold text-gray-600">対象月</label>
        <select
          value={month}
          onChange={(e) => router.push(`/commissions/statement?month=${e.target.value}`)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="text-sm text-gray-500 ml-auto">
          {statements.length}名 ・ 振込合計 <span className="font-bold text-gray-800">{yen(grandTotal)}</span>
        </span>
      </div>

      {/* 完了にし忘れた業務があると、その分だけ支払いが少なくなってしまうので先に知らせる */}
      {pendingHourly && pendingHourly.count > 0 && (
        <div className="mb-5 rounded-2xl bg-amber-50 border border-amber-200 p-4">
          <p className="text-sm font-bold text-amber-800 flex items-center gap-1.5">
            <AlertTriangle size={15} /> まだ「予定」のままの業務があります
          </p>
          <p className="text-xs text-amber-700 mt-1.5 leading-relaxed">
            {pendingHourly.count}件・{yen(pendingHourly.total)}（{pendingHourly.names.join("、")}）。
            この分は明細に含まれていません。実施済みであれば、スケジュールで「完了」にしてからもう一度ご確認ください。
          </p>
          <Link href="/schedule" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 underline mt-2">
            スケジュールを開く <ChevronRight size={12} />
          </Link>
        </div>
      )}

      {/* 前払いの差し引きがある月は、払う前に気付けるように出す */}
      {adjustTotal !== 0 && (
        <div className="mb-5 rounded-2xl bg-indigo-50 border border-indigo-200 p-4">
          <p className="text-sm font-bold text-indigo-800 flex items-center gap-1.5">
            <Wallet size={15} /> この月は調整が入っています
          </p>
          <p className="text-xs text-indigo-700 mt-1.5 leading-relaxed">
            前払いの差し引き・立替の精算で、合計 {adjustTotal < 0 ? "−" : "＋"}{yen(Math.abs(adjustTotal))}。
            <span className="font-bold">総支給額は変わりません。</span>
            支給日に振り込む額だけが変わります（下の金額は振り込む額です）。
          </p>
          <Link href="/commissions/adjustments" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 underline mt-2">
            前払い・差し引きを見る <ChevronRight size={12} />
          </Link>
        </div>
      )}

      {/* 差し引きが総支給額より多い人。マイナス振込はできないので先に知らせる */}
      {statements.some((e) => e.payable < 0) && (
        <div className="mb-5 rounded-2xl bg-red-50 border border-red-200 p-4">
          <p className="text-sm font-bold text-red-800 flex items-center gap-1.5">
            <AlertTriangle size={15} /> 差し引きが総支給額より多い人がいます
          </p>
          <p className="text-xs text-red-700 mt-1.5 leading-relaxed">
            {statements.filter((e) => e.payable < 0).map((e) => `${e.memberName}（${yen(e.payable)}）`).join("、")}。
            この月は引ききれないので、差し引きの金額を分けて、残りを翌月に回してください。
          </p>
        </div>
      )}

      {statements.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">🧾</p>
          <p className="text-sm font-semibold text-gray-600">この月の対象レッスンはありません</p>
        </div>
      ) : (
        <div className="space-y-2">
          {statements.map((e) => {
            const parts = [
              e.trainerLines.length > 0 && "レッスン",
              e.salesLines.length > 0 && "営業",
              e.hourlyLines.length > 0 && "業務",
              e.adjustmentLines.length > 0 && "調整",
            ].filter((v): v is string => !!v);
            return (
            <div key={e.memberId} className="bg-white rounded-2xl border border-gray-200">
            <Link
              href={`/commissions/statement/print?member=${e.memberId}&month=${month}`}
              className="flex items-center gap-3 p-4 hover:bg-gray-50 transition group"
            >
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <FileText size={18} className="text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 text-sm truncate">{e.memberName}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {e.trainerLines.length + e.salesLines.length + e.hourlyLines.length + e.adjustmentLines.length}件
                  {parts.length > 1 && `（${parts.join("＋")}）`}
                  <span className="ml-1.5">・{payDateShort(month, payDays?.[e.memberId])} 払い</span>
                </p>
              </div>
              {/* 出すのは振り込む額。総支給は変わらないので、引かれている月だけ並べて出す */}
              <div className="text-right flex-shrink-0">
                {e.adjustmentTotal !== 0 && (
                  <p className="text-[11px] text-gray-400 line-through">{yen(e.total)}</p>
                )}
                <p className="text-base font-bold text-gray-800">{yen(e.payable)}</p>
                {e.adjustmentTotal !== 0 && (
                  <p className={`text-[11px] mt-0.5 ${e.adjustmentTotal < 0 ? "text-red-600" : "text-green-600"}`}>
                    {e.adjustmentTotal < 0 ? "−" : "＋"}{yen(Math.abs(e.adjustmentTotal))} 調整
                  </p>
                )}
              </div>
              <ChevronRight size={16} className="text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
            </Link>
            {/* 明細を LINE で送る（文＋PDFのリンク）。払う額がある人だけ */}
            {(e.payable > 0 || e.total > 0) && (
              <div className="flex items-center justify-end gap-2 px-4 py-2 border-t border-[var(--portal-line)]">
                <span className="text-[11px] text-gray-500 mr-auto">明細を本人の LINE へ</span>
                <SendStatementLineButton
                  memberId={e.memberId} memberName={e.memberName} month={month} payable={e.payable}
                  state={lineStates?.[e.memberId] ?? "noLine"} sent={!!sentIds?.includes(e.memberId)}
                />
              </div>
            )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
