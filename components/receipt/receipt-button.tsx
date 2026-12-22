"use client";

import { useState } from "react";
import { Receipt, X, ExternalLink } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { RECEIPT_METHODS, RECEIPT_SUFFIXES, jstToday, type ReceiptDefaults, type ReceiptKind } from "@/lib/receipts-types";
import { getReceiptDefaultsAction } from "@/app/(dashboard)/receipts/actions";
import { useCanIssueReceipt } from "./receipt-access";

const METHOD_EN: Record<string, string> = { "": "(not shown)", 現金: "Cash", PayPay: "PayPay", クレジットカード: "Credit card", 銀行振込: "Bank transfer" };

/**
 * 1回分の領収書（2026-12-22 尚樹「領収書ボタンつけて」）。管理者と野口さんに出す（lib/receipt-access.ts。
 * ページが ReceiptAccessProvider で渡す。渡していない画面では出ない）。
 * 押すと宛名・金額・但し書き・お支払い方法・発行日を確かめる画面が開き、「PDFを開く」で
 * /receipts/pdf がPDFを返す。宛名は空欄のままでもよい（手書き・あとで聞く用）。
 */
export function ReceiptButton({ kind, id, variant = "text" }: { kind: ReceiptKind; id: string; variant?: "text" | "icon" }) {
  const tt = makeT(useLang());
  const allowed = useCanIssueReceipt();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [d, setD] = useState<ReceiptDefaults | null>(null);
  const [to, setTo] = useState("");
  const [suffix, setSuffix] = useState<string>("様");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [method, setMethod] = useState<string>("");
  const [issued, setIssued] = useState(jstToday());

  async function start() {
    setOpen(true); setError(""); setLoading(true);
    try {
      const r = await getReceiptDefaultsAction(kind, id);
      if (!r.ok) { setError(r.error); return; }
      setD(r.data);
      setTo(""); setSuffix(r.data.suffix); setAmount(String(r.data.amount)); setPurpose(r.data.purpose);
      setMethod(""); setIssued(jstToday());
    } catch {
      setError(tt("読み込めませんでした。時間をおいて試してください", "Couldn't load. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  const amountNum = Number(amount.replace(/[,\s円¥]/g, ""));
  const amountOk = Number.isInteger(amountNum) && amountNum > 0;
  if (!allowed) return null;
  const url = d ? `/receipts/pdf?${new URLSearchParams({ kind, id, to, suffix, amount: String(amountNum), purpose, method, issued })}` : "#";

  return (
    <>
      {variant === "icon" ? (
        <button type="button" onClick={start} title={tt("領収書", "Receipt")}
          className="p-1.5 text-gray-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition">
          <Receipt size={12} />
        </button>
      ) : (
        <button type="button" onClick={start}
          className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg transition border text-gray-600 bg-gray-50 hover:bg-blue-50 border-gray-200 hover:border-blue-300 hover:text-blue-600 whitespace-nowrap">
          <Receipt size={11} />{tt("領収書", "Receipt")}
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="relative bg-white w-full md:max-w-md rounded-t-3xl md:rounded-2xl p-5 pb-8 md:pb-5 shadow-2xl max-h-[92vh] overflow-y-auto text-left">
            <div className="flex items-center justify-between mb-4">
              <p className="text-base font-bold text-gray-900">{tt("領収書を作る", "Make a receipt")}</p>
              <button type="button" onClick={() => setOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg"><X size={16} /></button>
            </div>

            {loading && <div className="flex justify-center py-8"><Spinner size={20} /></div>}
            {!loading && error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

            {!loading && !error && d && (
              <div className="space-y-3 text-sm">
                <p className="text-xs text-gray-500">
                  {d.customerName}　{new Date(d.serviceDate).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}　No. {d.number}
                </p>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-600">{tt("宛名（空欄でも作れます）", "Addressee (can be left blank)")}</span>
                  <div className="flex gap-2 mt-1">
                    <input value={to} onChange={(e) => setTo(e.target.value)} maxLength={60}
                      placeholder={d.customerName} className="flex-1 border border-gray-300 rounded-lg px-3 py-2" />
                    <select value={suffix} onChange={(e) => setSuffix(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-2">
                      {RECEIPT_SUFFIXES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <button type="button" onClick={() => setTo(d.customerName)} className="text-xs text-blue-600 mt-1">
                    {tt(`「${d.customerName}」を入れる`, `Use "${d.customerName}"`)}
                  </button>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-600">{tt("金額（税込）", "Amount (tax incl.)")}</span>
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric"
                    className={cn("mt-1 w-full border rounded-lg px-3 py-2", amountOk ? "border-gray-300" : "border-red-400")} />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-600">{tt("但し書き（〜として）", "For (\"…として\")")}</span>
                  <input value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={80}
                    className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2" />
                </label>
                <div className="flex gap-2">
                  <label className="block flex-1">
                    <span className="text-xs font-semibold text-gray-600">{tt("お支払い方法", "Payment")}</span>
                    <select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-2 py-2">
                      {RECEIPT_METHODS.map((m) => <option key={m} value={m}>{m === "" ? tt("（書かない）", "(not shown)") : (tt(m, METHOD_EN[m] ?? m))}</option>)}
                    </select>
                  </label>
                  <label className="block flex-1">
                    <span className="text-xs font-semibold text-gray-600">{tt("発行日", "Issue date")}</span>
                    <input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-2 py-2" />
                  </label>
                </div>
                <a href={amountOk && issued ? url : undefined} target="_blank" rel="noopener"
                  aria-disabled={!amountOk || !issued}
                  className={cn("flex items-center justify-center gap-1.5 w-full rounded-xl py-2.5 font-semibold text-white",
                    amountOk && issued ? "bg-gray-900 hover:bg-gray-700" : "bg-gray-300 pointer-events-none")}>
                  <ExternalLink size={14} />{tt("PDFを開く", "Open PDF")}
                </a>
                <p className="text-xs text-gray-400">{tt("同じ回は、何度作っても同じ番号になります。", "The same session always gets the same number.")}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
