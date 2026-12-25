"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Ticket, CreditCard, Dumbbell, Sparkles, X, Pencil, ChevronDown, ChevronUp, Layers, UserPlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { Spinner } from "@/components/ui/spinner";
import type { Receivable } from "@/lib/payments-types";
import { SOURCE_TYPE_LABEL, PAYMENT_METHODS, type PaymentSourceType } from "@/lib/payments-types";
import { paymentFee, feeRate, isUnknownCard } from "@/lib/payment-fees";
import { recordPaymentAction, recordPaymentsBulkAction, unrecordPaymentAction } from "./actions";
import { ReceiptButton } from "@/components/receipt/receipt-button";
import { PageTitle, tabsWrap, tabButton, tabCount } from "@/components/ui/page-title";

function yen(n: number) { return `¥${Math.round(n).toLocaleString("ja-JP")}`; }

/**
 * 入金方法の選択肢。
 *
 * 記録ずみの方法が今の一覧に無いとき（料率を分ける前の「カード」など）は、
 * その方法も選択肢に残す。残さないと、編集して保存した瞬間に
 * ブラウザが勝手に先頭の「現金」に書き換えてしまう。
 */
function methodOptions(current?: string): string[] {
  const list = [...PAYMENT_METHODS] as string[];
  return current && !list.includes(current) ? [current, ...list] : list;
}

/** 入力中のカード手数料と手残りの案内。カード以外は何も出さない */
function FeeHint({ amount, method }: { amount: number; method: string }) {
  if (isUnknownCard(method)) {
    return (
      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">
        料率が分からない古い記録です。タッチかキー入力を選び直すと手数料を計算します。
      </p>
    );
  }
  const fee = paymentFee(amount, method);
  if (fee <= 0) return null;
  return (
    <p className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded-lg px-2 py-1.5">
      手数料 <span className="font-semibold text-rose-600 tabular-nums">−{yen(fee)}</span>
      <span className="text-gray-400">（{feeRate(method)}%）</span>
      　手元に入るのは <span className="font-semibold text-gray-900 tabular-nums">{yen(amount - fee)}</span>
    </p>
  );
}

/** 通信が切れたなど、サーバーまで届かなかったときの文言 */
function errorText(err: unknown): string {
  const m = (err as { message?: string } | null)?.message;
  return m ? `通信できませんでした（${m}）` : "通信できませんでした。電波のよいところでもう一度押してください";
}

/** 保存に失敗したときの理由。黙って閉じると「押したのに反映されない」になるので必ず出す */
function SaveError({ message }: { message: string }) {
  return (
    <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5 break-all">
      保存できませんでした：{message}
    </p>
  );
}

function todayStr() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function monthOptions() {
  const out: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${d.getFullYear()}年${d.getMonth() + 1}月` });
  }
  return out;
}

const TYPE_ICON: Record<PaymentSourceType, React.ReactNode> = {
  session_pass: <Ticket size={12} />,
  customer_plan: <CreditCard size={12} />,
  single_lesson: <Dumbbell size={12} />,
  trial_lesson: <Sparkles size={12} />,
  enrollment_fee: <UserPlus size={12} />,
};
const TYPE_CLS: Record<PaymentSourceType, string> = {
  session_pass: "bg-amber-100 text-amber-700",
  customer_plan: "bg-indigo-100 text-indigo-700",
  single_lesson: "bg-blue-100 text-blue-700",
  trial_lesson: "bg-purple-100 text-purple-700",
  enrollment_fee: "bg-emerald-100 text-emerald-700",
};

function PaymentForm({ item, onClose }: { item: Receivable; onClose: () => void }) {
  const router = useRouter();
  const { locked: saving, run } = useSubmitLock();
  const inputClass = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  // 手数料をその場で出すため、方法と金額だけ状態で持つ
  const [method, setMethod] = useState(item.payment?.method ?? "振込");
  const [amount, setAmount] = useState(item.payment?.amount ?? item.amount);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    await run(async () => {
      const res = await recordPaymentAction(fd).catch((err: unknown) => ({ ok: false as const, error: errorText(err) }));
      if (!res.ok) { setError(res.error); return; }
      router.refresh();
      onClose();
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
      <input type="hidden" name="sourceType" value={item.sourceType} />
      <input type="hidden" name="sourceId" value={item.sourceId} />
      <input type="hidden" name="customerId" value={item.customerId} />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] font-semibold text-gray-500 mb-1 block">入金日</label>
          <input type="date" name="paidAt" defaultValue={item.payment?.paidAt ?? todayStr()} className={inputClass} />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-gray-500 mb-1 block">入金額</label>
          <input
            type="number" name="amount" min="0" value={amount}
            onChange={(e) => setAmount(parseInt(e.target.value, 10) || 0)}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label className="text-[11px] font-semibold text-gray-500 mb-1 block">入金方法</label>
        <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
          {methodOptions(item.payment?.method).map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <FeeHint amount={amount} method={method} />
      <div>
        <label className="text-[11px] font-semibold text-gray-500 mb-1 block">メモ（任意）</label>
        <input name="note" defaultValue={item.payment?.note ?? ""} placeholder="振込人名義など" className={inputClass} />
      </div>
      {error && <SaveError message={error} />}
      <div className="flex gap-2 pt-0.5">
        <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-100 transition">キャンセル</button>
        <button type="submit" disabled={saving} className="flex-1 py-2 rounded-lg bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition">
          {saving && <Spinner size={13} />}{item.payment ? "入金を更新" : "入金済みにする"}
        </button>
      </div>
    </form>
  );
}

export function BulkPaymentForm({ items, onClose }: { items: Receivable[]; onClose: () => void }) {
  const router = useRouter();
  const { locked: saving, run } = useSubmitLock();
  const inputClass = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const total = items.reduce((s, r) => s + r.amount, 0);
  const [method, setMethod] = useState("振込");
  // まとめ入金は1件ずつカードを通すので、手数料も1件ずつかかる
  const bulkFee = items.reduce((s, r) => s + paymentFee(r.amount, method), 0);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("items", JSON.stringify(items.map((r) => ({
      sourceType: r.sourceType, sourceId: r.sourceId, customerId: r.customerId, amount: r.amount,
    }))));
    setError(null);
    await run(async () => {
      const res = await recordPaymentsBulkAction(fd).catch((err: unknown) => ({ ok: false as const, error: errorText(err) }));
      if (!res.ok) { setError(res.error); return; }
      router.refresh();
      onClose();
    });
  }

  return (
    <form onSubmit={onSubmit} className="p-3 rounded-xl bg-violet-50 border border-violet-200 space-y-2.5">
      <p className="text-xs text-violet-700 font-medium">未入金 {items.length}件（合計 {yen(total)}）をまとめて入金済みにします</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] font-semibold text-gray-500 mb-1 block">入金日</label>
          <input type="date" name="paidAt" defaultValue={todayStr()} className={inputClass} />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-gray-500 mb-1 block">入金方法</label>
          <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>
      {bulkFee > 0 && (
        <p className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded-lg px-2 py-1.5">
          手数料 <span className="font-semibold text-rose-600 tabular-nums">−{yen(bulkFee)}</span>
          <span className="text-gray-400">（{feeRate(method)}% × {items.length}件）</span>
          　手元に入るのは <span className="font-semibold text-gray-900 tabular-nums">{yen(total - bulkFee)}</span>
        </p>
      )}
      <div>
        <label className="text-[11px] font-semibold text-gray-500 mb-1 block">メモ（任意）</label>
        <input name="note" placeholder="振込人名義など" className={inputClass} />
      </div>
      {error && <SaveError message={error} />}
      <div className="flex gap-2 pt-0.5">
        <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-100 transition">キャンセル</button>
        <button type="submit" disabled={saving} className="flex-1 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:bg-violet-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition">
          {saving && <Spinner size={13} />}まとめて入金済みにする
        </button>
      </div>
    </form>
  );
}

export function PaymentRow({ item, canEdit }: { item: Receivable; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { locked: removing, run: runRemove } = useSubmitLock();
  const paid = !!item.payment;
  const fee = paymentFee(item.payment?.amount ?? item.amount, item.payment?.method);

  function unrecord() {
    if (removing) return;
    if (!confirm("入金記録を取り消しますか？")) return;
    runRemove(async () => {
      const res = await unrecordPaymentAction(item.sourceType, item.sourceId)
        .catch((err: unknown) => ({ ok: false as const, error: errorText(err) }));
      if (!res.ok) { alert(`取り消せませんでした：${res.error}`); return; }
      router.refresh();
    });
  }

  return (
    <div className={cn("rounded-2xl border p-3.5", paid ? "bg-white border-gray-200" : "bg-amber-50/40 border-amber-200")}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex-shrink-0">
          {paid ? <CheckCircle2 size={20} className="text-green-600" /> : <Circle size={20} className="text-amber-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold", TYPE_CLS[item.sourceType])}>
              {TYPE_ICON[item.sourceType]} {SOURCE_TYPE_LABEL[item.sourceType]}
            </span>
            <span className="text-sm font-semibold text-gray-900 truncate">{item.customerName}</span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{item.label} ・ {item.date}</p>
          {paid && (
            <>
              <p className="text-[11px] text-green-700 mt-1">
                入金済 {item.payment?.paidAt ?? ""}{item.payment?.method ? ` ・ ${item.payment.method}` : ""}
                {item.payment && item.payment.amount !== item.amount ? ` ・ ${yen(item.payment.amount)}` : ""}
                {item.payment?.note ? ` ・ ${item.payment.note}` : ""}
              </p>
              {canEdit && fee > 0 && (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  手数料 <span className="text-rose-600 font-semibold tabular-nums">−{yen(fee)}</span>
                  　手残り <span className="text-gray-900 font-semibold tabular-nums">{yen((item.payment?.amount ?? item.amount) - fee)}</span>
                </p>
              )}
              {canEdit && isUnknownCard(item.payment?.method) && (
                <p className="text-[11px] text-amber-700 mt-0.5">
                  ⚠ カードの種類が未設定です。タッチかキー入力を選び直すと手数料に反映されます。
                </p>
              )}
            </>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <span className="text-base font-bold text-gray-900 tabular-nums">{yen(item.amount)}</span>
          {paid && item.payment && (
            <ReceiptButton kind="payment" id={item.payment.id} label={item.label} date={item.date} />
          )}
          {!canEdit ? null : paid ? (
            <div className="flex items-center gap-1">
              <button onClick={() => setOpen((v) => !v)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" aria-label="編集"><Pencil size={13} /></button>
              <button onClick={unrecord} disabled={removing} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition disabled:opacity-50" aria-label="取消">
                {removing ? <Spinner size={13} /> : <X size={14} />}
              </button>
            </div>
          ) : (
            <button onClick={() => setOpen((v) => !v)} className="text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg px-2.5 py-1.5 transition">
              入金記録
            </button>
          )}
        </div>
      </div>
      {canEdit && open && <PaymentForm item={item} onClose={() => setOpen(false)} />}
    </div>
  );
}

// ─── 顧客・法人ごとにまとめた1グループ（1レッスンごとに行が並んで埋もれるのを防ぐ） ───
function CustomerPaymentGroup({ billerId, billerName, items, canEdit, month, allItems }: {
  billerId: string; billerName: string; items: Receivable[]; canEdit: boolean; month: string;
  /** 絞り込み（入金済み・未入金）に関係なく、このお客さまのその月の全部 */
  allItems: Receivable[];
}) {
  const unpaid = items.filter((r) => !r.payment);
  // 常に閉じた状態で開く。1件のグループだけ開いておくと、他の画面から戻るたびに
  // そこが開いて見えて一覧が揃わないため、件数に関わらず畳んでおく。
  const [expanded, setExpanded] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const total = items.reduce((s, r) => s + r.amount, 0);
  const unpaidTotal = unpaid.reduce((s, r) => s + r.amount, 0);

  return (
    <div className={cn("rounded-2xl border overflow-hidden", unpaid.length > 0 ? "bg-amber-50/30 border-amber-200" : "bg-white border-gray-200")}>
      <button onClick={() => setExpanded((v) => !v)} className="w-full flex items-center gap-3 px-3.5 py-3 hover:bg-black/[0.02] transition text-left">
        <div className="mt-0.5 flex-shrink-0">
          {unpaid.length === 0 ? <CheckCircle2 size={18} className="text-green-600" /> : <Circle size={18} className="text-amber-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 truncate">{billerName}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {items.length}件 ・ {yen(total)}
            {unpaid.length > 0 && <span className="text-amber-600 font-medium">　未入金 {unpaid.length}件・{yen(unpaidTotal)}</span>}
          </p>
        </div>
        {expanded ? <ChevronUp size={16} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={16} className="text-gray-400 flex-shrink-0" />}
      </button>
      {expanded && (
        <div className="border-t border-gray-100 px-3 py-2.5 space-y-2 bg-white/60">
          {canEdit && unpaid.length > 1 && (
            bulkOpen ? (
              <BulkPaymentForm items={unpaid} onClose={() => setBulkOpen(false)} />
            ) : (
              <button
                onClick={() => setBulkOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl py-2.5 transition"
              >
                <Layers size={14} /> {unpaid.length}件をまとめて入金記録
              </button>
            )
          )}
          {/* その月の分が全部入金済みなら、1か月分を1枚にまとめた領収書（2026-12-25。請求書の画面の領収書の代わり） */}
          {allItems.length > 1 && allItems.every((r) => !!r.payment) && (
            <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-2">
              <p className="text-xs text-green-800 flex-1 min-w-0">
                {Number(month.slice(5))}月分は全部入金済みです。1枚にまとめた領収書も作れます（{yen(allItems.reduce((s, r) => s + (r.payment?.amount ?? r.amount), 0))}）
              </p>
              <ReceiptButton kind="group" id={billerId} month={month} />
            </div>
          )}
          {items.map((r) => <PaymentRow key={`${r.sourceType}-${r.sourceId}`} item={r} canEdit={canEdit} />)}
        </div>
      )}
    </div>
  );
}

export function PaymentsClient({
  receivables, month, billerMap = {}, canEdit = true,
}: {
  receivables: Receivable[];
  month: string;
  billerMap?: Record<string, { id: string; name: string }>;
  /** 入金の記録を付けられるか（管理者）。野口さんは見るのと領収書だけ（2026-12-22） */
  canEdit?: boolean;
}) {
  const router = useRouter();
  const options = useMemo(() => monthOptions(), []);
  const [filter, setFilter] = useState<"all" | "unpaid" | "paid">("all");

  const total = receivables.reduce((s, r) => s + r.amount, 0);
  const paidItems = receivables.filter((r) => r.payment);
  const paidTotal = paidItems.reduce((s, r) => s + (r.payment?.amount ?? r.amount), 0);
  const unpaidItems = receivables.filter((r) => !r.payment);
  const unpaidTotal = unpaidItems.reduce((s, r) => s + r.amount, 0);
  // 入金済みのうち、カード決済で引かれた手数料
  const feeTotal = paidItems.reduce((s, r) => s + paymentFee(r.payment?.amount ?? r.amount, r.payment?.method), 0);
  const unknownCards = paidItems.filter((r) => isUnknownCard(r.payment?.method)).length;

  const shown = receivables.filter((r) =>
    filter === "all" ? true : filter === "paid" ? !!r.payment : !r.payment,
  );

  // まとめた領収書は、絞り込みに関係なくそのお客さまの月の全部で決める
  const allByBiller = useMemo(() => {
    const m = new Map<string, Receivable[]>();
    for (const r of receivables) {
      const key = billerMap[r.customerId]?.id ?? r.customerId;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(r);
    }
    return m;
  }, [receivables, billerMap]);

  // 同じ会社・人物(billingToCustomerId でまとめ先が同じ顧客)ごとにグルーピングする。
  // 入会金もその人のまとまりに入れる（2026-12-10 尚樹「入会金も人でまとめて。入会金だけ別はわかりにくい」。
  // 12/2〜12/9 は別の箱にしていた）。行には「入会金」の札が付き、まとめて入金記録にも入る。
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; billerName: string; items: Receivable[] }>();
    for (const r of shown) {
      const biller = billerMap[r.customerId];
      const key = biller?.id ?? r.customerId;
      const name = biller?.name ?? r.customerName;
      if (!map.has(key)) map.set(key, { key, billerName: name, items: [] });
      map.get(key)!.items.push(r);
    }
    for (const g of map.values()) g.items.sort((a, b) => b.date.localeCompare(a.date));
    // 未入金を含むグループを先に、件数が多い順で並べる
    return Array.from(map.values()).sort((a, b) => {
      const aUnpaid = a.items.some((r) => !r.payment) ? 1 : 0;
      const bUnpaid = b.items.some((r) => !r.payment) ? 1 : 0;
      return bUnpaid - aUnpaid || b.items.length - a.items.length;
    });
  }, [shown, billerMap]);

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto pb-10">
      <PageTitle
        title="入金管理"
        sub="売上（回数券・月額プラン・都度払い・体験レッスン・入会金）の入金を記録します。領収書はここで作ります：入金済みの行の「領収書」で1件ずつ、お客さまの月の分が全部入金済みなら、まとめて1枚にもできます"
      />

      <div className="flex items-center gap-3 mb-4">
        <label className="text-sm font-semibold text-gray-600">対象月</label>
        <select
          value={month}
          onChange={(e) => router.push(`/admin/payments?month=${e.target.value}`)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {/* サマリー */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-3">
          <p className="text-[11px] font-semibold text-gray-500">売上合計</p>
          <p className="text-lg font-bold text-gray-900 tabular-nums">{yen(total)}</p>
          <p className="text-[10px] text-gray-400">{receivables.length}件</p>
        </div>
        <div className="bg-green-50 rounded-2xl border border-green-100 p-3">
          <p className="text-[11px] font-semibold text-green-600">入金済</p>
          <p className="text-lg font-bold text-green-700 tabular-nums">{yen(paidTotal)}</p>
          <p className="text-[10px] text-green-500">{paidItems.length}件</p>
        </div>
        <div className="bg-amber-50 rounded-2xl border border-amber-100 p-3">
          <p className="text-[11px] font-semibold text-amber-600">未入金</p>
          <p className="text-lg font-bold text-amber-700 tabular-nums">{yen(unpaidTotal)}</p>
          <p className="text-[10px] text-amber-500">{unpaidItems.length}件</p>
        </div>
      </div>

      {/* カード手数料。かかっている月だけ出す */}
      {canEdit && feeTotal > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-3 mb-4 flex items-center gap-3">
          <CreditCard size={16} className="text-rose-500 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold text-gray-500">決済手数料</p>
            <p className="text-[10px] text-gray-400">この月の売上のうち、カード・PayPayで入金済みのぶん</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-rose-600 tabular-nums">−{yen(feeTotal)}</p>
            <p className="text-[10px] text-gray-500">手残り {yen(paidTotal - feeTotal)}</p>
          </div>
        </div>
      )}
      {canEdit && unknownCards > 0 && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-4">
          カードの種類が未設定の入金が{unknownCards}件あります。タッチかキー入力を選び直すと手数料に反映されます。
        </p>
      )}

      {/* フィルタ */}
      <div className={cn(tabsWrap, "mb-4")}>
        {([["all", "すべて", receivables.length], ["unpaid", "未入金", unpaidItems.length], ["paid", "入金済", paidItems.length]] as const).map(([key, label, n]) => (
          <button key={key} onClick={() => setFilter(key)}
            className={tabButton(filter === key)}>
            {label}
            <span className={tabCount(filter === key)}>{n}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">🧾</p>
          <p className="text-sm font-semibold text-gray-600">該当する売上はありません</p>
          <p className="text-xs text-gray-400 mt-1">回数券・月額プランの購入や、都度レッスン・体験レッスンがあると表示されます</p>
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((g) => (
            <CustomerPaymentGroup key={g.key} billerId={g.key} billerName={g.billerName} items={g.items} canEdit={canEdit} month={month} allItems={allByBiller.get(g.key) ?? g.items} />
          ))}
        </div>
      )}
    </div>
  );
}
