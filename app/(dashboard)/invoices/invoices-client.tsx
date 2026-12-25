"use client";

import type { BillerPayState } from "@/lib/receivables-load";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, ChevronRight, AlertTriangle, Check } from "lucide-react";
import type { CustomerInvoice, FctSummary } from "@/lib/invoices";
import { WITHHOLDING_RATE } from "@/lib/fct-types";
import { formatSentAt } from "@/lib/invoice-mail-types";
import { PageTitle } from "@/components/ui/page-title";
import { setInvoiceDoneAction } from "./actions";

/** FCT分の完了の印の鍵（lib/invoice-done.ts の FCT_BILL_KEY と同じ） */
const FCT_KEY = "fct";

/** コース未設定で請求書に載っていない実施済みレッスン */
export interface UncountedLesson {
  id: string;
  date: string;
  customerName: string;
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

export function InvoicesClient({
  invoices, month, uncounted = [], fct, lastMail = {}, done = {}, doneReady = true, payStates = {},
}: {
  /** 請求先ごとの入金のようす（入金の画面と同じ数え方） */
  payStates?: Record<string, BillerPayState>;
  /** 完了の印（請求先の顧客ID・"fct" → 付けた時刻） */
  done?: Record<string, string>;
  /** 完了の印を残す表があるか（SQL未反映なら false） */
  doneReady?: boolean;
  /** 請求先ごとの、いちばん新しいメール送信の記録（いつ・どこへ） */
  lastMail?: Record<string, { at: string; to: string; pending: boolean }>;
  invoices: CustomerInvoice[];
  month: string;
  uncounted?: UncountedLesson[];
  /** FCT経由のお客さま（請求書は出さず、FCTからまとめて入る分） */
  fct?: FctSummary;
}) {
  const router = useRouter();
  const options = useMemo(() => monthOptions(), []);
  const grandTotal = invoices.reduce((s, inv) => s + inv.total, 0);
  // 押したらすぐ見た目を変える（サーバーの返事を待たない）。失敗したら元に戻す
  const [localDone, setLocalDone] = useState<Record<string, boolean>>({});
  const [doneError, setDoneError] = useState("");
  const [, startTransition] = useTransition();
  const isDone = (key: string) => localDone[key] ?? !!done[key];
  const doneCount = invoices.filter((inv) => isDone(inv.customerId)).length;

  function toggleDone(key: string, label: string) {
    if (!doneReady) {
      setDoneError("完了の印を残す表がまだありません。SQL（20261125000001_invoice_done.sql）を Supabase で流してください");
      return;
    }
    const next = !isDone(key);
    // 押し間違いを防ぐため、付けるときも外すときも一度確かめる（2026-11-30 尚樹）
    const monthLabel = `${Number(month.split("-")[1])}月分`;
    if (!window.confirm(next ? `${label}の${monthLabel}の請求書を「完了」にしますか？` : `${label}の${monthLabel}の「完了」を外しますか？`)) return;
    setLocalDone((m) => ({ ...m, [key]: next }));
    setDoneError("");
    startTransition(async () => {
      const r = await setInvoiceDoneAction(key, label, month, next);
      if (!r.ok) {
        setLocalDone((m) => ({ ...m, [key]: !next }));
        setDoneError(r.error);
      } else {
        router.refresh();
      }
    });
  }

  // FCT分。請求書は出さないが、FCTから届く明細と突き合わせられるように件数と合計を出す
  const fctBox = fct && fct.rows.length > 0 && (
        <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-gray-800">FCT分</p>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">請求書なし</span>
            <span className="ml-auto text-sm text-gray-500">
              {fct.count}件 ・ <span className="font-bold text-gray-800">{yen(fct.total)}</span>
            </span>
            <DoneButton done={isDone(FCT_KEY)} onClick={() => toggleDone(FCT_KEY, "FCT分")} />
          </div>
          <p className="text-xs text-gray-400 mt-1">
            FCT経由のお客さま。請求書は出さず、FCTからまとめて入ります。会場代はかかりません。
          </p>
          <div className="mt-2.5 space-y-1">
            {fct.rows.map((r) => (
              <div key={r.customerId} className="flex items-center gap-2 text-xs bg-gray-50 rounded-lg px-2.5 py-1.5">
                <span className="font-semibold text-gray-700 truncate">{r.customerName}</span>
                <span className="text-gray-400">{r.count}回</span>
                <span className="ml-auto font-bold text-gray-700">{yen(r.amount)}</span>
              </div>
            ))}
          </div>
          {/* FCTの支払明細と同じ並び。通帳と突き合わせられるように振込予定額まで出す */}
          <dl className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-xs">
            <div className="flex">
              <dt className="text-gray-500">税抜</dt>
              <dd className="ml-auto text-gray-700">{yen(fct.net)}</dd>
            </div>
            <div className="flex">
              <dt className="text-gray-500">消費税 10%</dt>
              <dd className="ml-auto text-gray-700">{yen(fct.tax)}</dd>
            </div>
            <div className="flex">
              <dt className="text-gray-500">源泉＆復興税 {WITHHOLDING_RATE}%</dt>
              <dd className="ml-auto text-gray-700">−{yen(fct.withholding)}</dd>
            </div>
            <div className="flex pt-1 border-t border-gray-100">
              <dt className="font-bold text-gray-700">振込予定額</dt>
              <dd className="ml-auto font-bold text-gray-900">{yen(fct.transfer)}</dd>
            </div>
          </dl>
          <p className="text-[11px] text-gray-400 mt-2">
            FCT直営店のレンタル代や日報遅延ペナルティは含みません（明細ではここからさらに引かれます）。
          </p>
        </div>
      );
  // 完了していない請求先を上に。同じ側どうしは今までの並びのまま（並べ替えは押したその場で効く）
  const sortedInvoices = [...invoices].sort((a, b) => Number(isDone(a.customerId)) - Number(isDone(b.customerId)));

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <PageTitle
        title="請求書"
        sub="お客さまごとに、月の請求書を作って送ります。入金の記録と領収書は「入金」の画面です"
      />

      <div className="flex items-center gap-3 mb-5">
        <label className="text-sm font-semibold text-gray-600 whitespace-nowrap">対象月</label>
        <select
          value={month}
          onChange={(e) => router.push(`/invoices?month=${e.target.value}`)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="text-sm text-gray-500 ml-auto text-right">
          {invoices.length}件 ・ 合計 <span className="font-bold text-gray-800">{yen(grandTotal)}</span>
          {invoices.length > 0 && (
            <span className="block text-xs">
              完了 <span className={`font-bold ${doneCount === invoices.length ? "text-green-700" : "text-gray-800"}`}>{doneCount}</span> / {invoices.length}
            </span>
          )}
        </span>
      </div>

      {doneError && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{doneError}</p>
      )}

      {uncounted.length > 0 && (
        <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-600 flex-shrink-0" />
            <p className="text-sm font-semibold text-amber-800">
              請求に含まれていないレッスンが{uncounted.length}件あります
            </p>
          </div>
          <p className="text-xs text-amber-700 mt-1">
            コースが未設定のため請求書の明細に載りません。レッスンを開いてコース（都度・月会費・回数券）を選んでください。
          </p>
          <div className="mt-2.5 space-y-1">
            {uncounted.map((l) => (
              <Link
                key={l.id}
                href={`/schedule/${l.id}`}
                className="flex items-center gap-2 text-xs text-amber-900 bg-white/70 rounded-lg px-2.5 py-1.5 hover:bg-white transition"
              >
                <span className="text-amber-600">{l.date}</span>
                <span className="font-semibold truncate">{l.customerName}</span>
                <ChevronRight size={12} className="ml-auto flex-shrink-0 text-amber-500" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* 完了していないものを上に（2026-12-02 尚樹「完了してないのをどんどん上に上げていって」）。FCT分も、完了したら一覧の下へ回す */}
      {!isDone(FCT_KEY) && fctBox}

      {invoices.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">🧾</p>
          <p className="text-sm font-semibold text-gray-600">この月の請求はありません</p>
          <p className="text-xs text-gray-400 mt-1">月額プラン・回数券の購入や都度レッスンがあると表示されます</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sortedInvoices.map((inv) => {
            const d = isDone(inv.customerId);
            return (
            <div
              key={inv.customerId}
              className={`flex items-center gap-2 rounded-2xl border p-2 pr-3 transition ${d ? "bg-gray-50 border-gray-200" : "bg-white border-gray-200 hover:border-blue-300"}`}
            >
            <Link
              href={`/invoices/print?customer=${inv.customerId}&month=${month}`}
              className="flex flex-1 min-w-0 items-center gap-3 p-2 group"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${d ? "bg-green-100" : "bg-blue-100"}`}>
                {d ? <Check size={18} className="text-green-700" /> : <FileText size={18} className="text-blue-600" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className={`font-semibold text-sm truncate ${d ? "text-gray-500" : "text-gray-900"}`}>{inv.customerName}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {inv.lines.length}明細
                  {/* スマホは名前を切らないよう、金額を名前の下に出す */}
                  <span className={`sm:hidden ml-2 text-sm font-bold ${d ? "text-gray-500" : "text-gray-800"}`}>{yen(inv.total)}</span>
                </p>
                {lastMail[inv.customerId] && (
                  <p className={`text-[11px] mt-0.5 truncate ${lastMail[inv.customerId].pending ? "text-amber-700" : "text-green-700"}`}>
                    {lastMail[inv.customerId].pending ? "送信を確かめてください " : "メール送信 "}
                    <span className="font-semibold tabular-nums">{formatSentAt(lastMail[inv.customerId].at)}</span>
                    <span className="text-gray-400"> → {lastMail[inv.customerId].to}</span>
                  </p>
                )}
              </div>
              <p className={`hidden sm:block text-base font-bold ${d ? "text-gray-500" : "text-gray-800"}`}>{yen(inv.total)}</p>
              <ChevronRight size={16} className="hidden sm:block text-gray-400 group-hover:text-blue-500 transition flex-shrink-0" />
            </Link>
            {inv.total > 0 && payStates[inv.customerId] && <PayBadge state={payStates[inv.customerId]} month={month} />}
            <DoneButton done={d} onClick={() => toggleDone(inv.customerId, inv.customerName)} />
            </div>
            );
          })}
        </div>
      )}

      {isDone(FCT_KEY) && fctBox && <div className="mt-5">{fctBox}</div>}
    </div>
  );
}

/** 入金のようす。押すと入金の画面（記録と領収書はそこ）へ */
function PayBadge({ state, month }: { state: BillerPayState; month: string }) {
  const look = state === "paid"
    ? { text: "入金済み", cls: "bg-green-50 border-green-200 text-green-700" }
    : state === "partial"
      ? { text: "一部入金", cls: "bg-amber-50 border-amber-200 text-amber-700" }
      : { text: "未入金", cls: "bg-white border-gray-300 text-gray-500" };
  return (
    <Link href={`/admin/payments?month=${month}`} className={`flex-shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap ${look.cls}`}>
      {look.text}
    </Link>
  );
}

/** 完了の印のボタン（押すたびに 完了 ⇔ 未） */
function DoneButton({ done, onClick }: { done: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={done}
      className={`flex-shrink-0 flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
        done
          ? "bg-green-600 border-green-600 text-white"
          : "bg-white border-gray-300 text-gray-500 hover:border-green-500 hover:text-green-700"
      }`}
    >
      <Check size={13} /> 完了
    </button>
  );
}
