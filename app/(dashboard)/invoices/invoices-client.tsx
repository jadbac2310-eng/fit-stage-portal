"use client";

import type { BillerPayState } from "@/lib/receivables-load";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, ChevronRight, AlertTriangle, Check, Wallet } from "lucide-react";
import type { CustomerInvoice, FctSummary } from "@/lib/invoices";
import { WITHHOLDING_RATE } from "@/lib/fct-types";
import { formatSentAt } from "@/lib/invoice-mail-types";
import { invoiceStep, type InvoiceStep } from "@/lib/invoice-step";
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
  /** 「送った」の印（請求先の顧客ID → 付けた時刻）。"fct" は FCT の明細と確かめた印 */
  done?: Record<string, string>;
  /** 印を残す表があるか（SQL未反映なら false） */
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
  const stepOf = (inv: CustomerInvoice): InvoiceStep => {
    const mail = lastMail[inv.customerId];
    return invoiceStep({
      total: inv.total, pay: payStates[inv.customerId],
      marked: isDone(inv.customerId), mailed: !!mail && !mail.pending,
    });
  };

  function toggleDone(key: string, label: string) {
    if (!doneReady) {
      setDoneError("印を残す表がまだありません。SQL（20261125000001_invoice_done.sql）を Supabase で流してください");
      return;
    }
    const next = !isDone(key);
    // 押し間違いを防ぐため、付けるときも外すときも一度確かめる（2026-11-30 尚樹）
    const monthLabel = `${Number(month.split("-")[1])}月分`;
    const word = key === FCT_KEY ? "確かめた" : "送った";
    if (!window.confirm(next
      ? `${label}の${monthLabel}を「${word}」にしますか？`
      : `${label}の${monthLabel}の「${word}」の印を外しますか？`)) return;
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
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-gray-800 whitespace-nowrap">FCT分</p>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">請求書なし</span>
            <span className="ml-auto text-sm text-gray-500">
              {fct.count}件 ・ <span className="font-bold text-gray-800">{yen(fct.total)}</span>
            </span>
            <button
              type="button"
              onClick={() => toggleDone(FCT_KEY, "FCT分")}
              aria-pressed={isDone(FCT_KEY)}
              className={`flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                isDone(FCT_KEY) ? "bg-green-600 border-green-600 text-white" : "bg-white border-gray-300 text-gray-600 hover:border-green-500"
              }`}
            >
              <Check size={13} /> {isDone(FCT_KEY) ? "確かめた" : "明細を確かめた"}
            </button>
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
  // いまどこまで進んだかで3つに分ける（送る → 入金待ち → 終わり）。分けた中は今までの並びのまま
  const groups: Record<InvoiceStep, CustomerInvoice[]> = { send: [], wait: [], done: [] };
  for (const inv of invoices) groups[stepOf(inv)].push(inv);
  const card = (inv: CustomerInvoice, step: InvoiceStep) => (
    <InvoiceCard
      key={inv.customerId}
      inv={inv}
      step={step}
      month={month}
      mail={lastMail[inv.customerId]}
      pay={payStates[inv.customerId]}
      marked={isDone(inv.customerId)}
      markedAt={done[inv.customerId]}
      onToggle={() => toggleDone(inv.customerId, inv.customerName)}
    />
  );

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <PageTitle
        title="請求書"
        sub="送る → 入金を待つ → 終わり、の順に分けて出します。入金を記録すると、自動で「終わり」に移ります"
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

      {!isDone(FCT_KEY) && fctBox}

      {invoices.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">🧾</p>
          <p className="text-sm font-semibold text-gray-600">この月の請求はありません</p>
          <p className="text-xs text-gray-400 mt-1">月額プラン・回数券の購入や都度レッスンがあると表示されます</p>
        </div>
      ) : (
        <div className="space-y-6">
          <section>
            <StepHead no="1" title="これから送る" count={groups.send.length} tone="bg-red-600" note="まだ請求書を送っていない、入金もまだの方" />
            {groups.send.length === 0
              ? <p className="px-1 py-2 text-xs text-gray-500">ありません</p>
              : <div className="space-y-2">{groups.send.map((inv) => card(inv, "send"))}</div>}
          </section>
          <section>
            <StepHead no="2" title="入金待ち" count={groups.wait.length} tone="bg-blue-800" note="請求書は送った方。入金があったら「入金を記録する」を押してください" />
            {groups.wait.length === 0
              ? <p className="px-1 py-2 text-xs text-gray-500">ありません</p>
              : <div className="space-y-2">{groups.wait.map((inv) => card(inv, "wait"))}</div>}
          </section>
          {groups.done.length > 0 && (
            <details className="group/done">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <StepHead no="3" title="終わり（入金済み）" count={groups.done.length} tone="bg-green-700" note="もう何もしなくて大丈夫です。押すと開きます" chevron />
              </summary>
              <div className="space-y-2">{groups.done.map((inv) => card(inv, "done"))}</div>
            </details>
          )}
        </div>
      )}

      {isDone(FCT_KEY) && fctBox && <div className="mt-5">{fctBox}</div>}
    </div>
  );
}

/** まとまりの見出し（番号・名前・人数・どういう人か） */
function StepHead({ no, title, count, tone, note, chevron }: {
  no: string; title: string; count: number; tone: string; note: string; chevron?: boolean;
}) {
  return (
    <div className="mb-2 border-b-2 border-blue-900 pb-1.5">
      <div className="flex items-center gap-2">
        <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${tone}`}>{no}</span>
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        <span className="text-sm font-bold text-gray-600">{count}件</span>
        {chevron && <ChevronRight size={18} className="ml-auto text-gray-500 transition-transform group-open/done:rotate-90" />}
      </div>
      <p className="mt-0.5 text-xs text-gray-500">{note}</p>
    </div>
  );
}

const MAIN_BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700";
const SUB_BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50";

/** 請求先1件。押す所は全部、何が起きるかを字で書いたボタンにする（2027-01-02 尚樹「請求書押すのは文字ないし」） */
function InvoiceCard({ inv, step, month, mail, pay, marked, markedAt, onToggle }: {
  inv: CustomerInvoice;
  step: InvoiceStep;
  month: string;
  mail?: { at: string; to: string; pending: boolean };
  pay?: BillerPayState;
  marked: boolean;
  markedAt?: string;
  onToggle: () => void;
}) {
  const printHref = `/invoices/print?customer=${inv.customerId}&month=${month}`;
  const payHref = `/admin/payments?month=${month}`;
  return (
    <div className="rounded-xl border border-gray-300 bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-bold text-gray-900 [overflow-wrap:anywhere]">{inv.customerName}</p>
        <p className="flex-shrink-0 text-base font-bold tabular-nums text-gray-900">{yen(inv.total)}</p>
      </div>
      <div className="mt-0.5 space-y-0.5 text-xs">
        {mail && (
          <p className={`[overflow-wrap:anywhere] ${mail.pending ? "text-amber-700" : "text-gray-600"}`}>
            {mail.pending
              ? <>{formatSentAt(mail.at)} のメールが届いたか分かりません。Gmail の「送信済み」を見てください</>
              : <>{formatSentAt(mail.at)} にメールで送信 → {mail.to}</>}
          </p>
        )}
        {marked && step !== "done" && (
          <p className="text-gray-600">
            {markedAt ? `${formatSentAt(markedAt)} に「送った」の印` : "「送った」の印あり"}
            <button type="button" onClick={onToggle} className="ml-2 py-1 text-gray-500 underline">印を外す</button>
          </p>
        )}
        {pay === "partial" && <p className="font-semibold text-amber-700">一部だけ入金済み</p>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {step === "send" && (
          <>
            <Link href={printHref} className={MAIN_BTN}><FileText size={15} /> 請求書を送る</Link>
            <button type="button" onClick={onToggle} className={SUB_BTN}><Check size={15} /> もう送った</button>
          </>
        )}
        {step === "wait" && (
          <>
            <Link href={payHref} className={MAIN_BTN}><Wallet size={15} /> 入金を記録する</Link>
            <Link href={printHref} className={SUB_BTN}><FileText size={15} /> 請求書を見る</Link>
          </>
        )}
        {step === "done" && (
          <>
            <Link href={printHref} className={SUB_BTN}><FileText size={15} /> 請求書を見る</Link>
            <Link href={payHref} className={SUB_BTN}><Wallet size={15} /> 入金・領収書</Link>
          </>
        )}
      </div>
    </div>
  );
}
