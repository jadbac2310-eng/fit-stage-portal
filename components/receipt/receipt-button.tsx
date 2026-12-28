"use client";

import { useState } from "react";
import { Receipt, X, ExternalLink, Share } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { RECEIPT_METHODS, RECEIPT_SUFFIXES, jstToday, type ReceiptDefaults, type ReceiptKind } from "@/lib/receipts-types";
import { getReceiptDefaultsAction } from "@/app/(dashboard)/receipts/actions";

const METHOD_EN: Record<string, string> = { "": "(not shown)", 現金: "Cash", PayPay: "PayPay", クレジットカード: "Credit card", 銀行振込: "Bank transfer" };

/**
 * 領収書のボタン（lib/receipts-types.ts）。入金の画面の「入金済み」の行と、お客さまごとのまとまり（1か月分を1枚に）に置く。
 * 押すと宛名・金額・但し書き・お支払い方法・発行日を確かめる画面が開き、「PDFを開く」で /receipts/pdf がPDFを返す。
 * 宛名は空欄のままでもよい。置いた画面がすでに見られる人を絞っているので、ここでは確かめない（サーバーで確かめる）。
 */
export function ReceiptButton({ kind, id, month, label, date, variant = "text" }: {
  kind: ReceiptKind; id: string; month?: string; label?: string; date?: string; variant?: "text" | "icon";
}) {
  const tt = makeT(useLang());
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
  const [sharing, setSharing] = useState(false);

  async function start() {
    setOpen(true); setError(""); setLoading(true);
    try {
      const r = await getReceiptDefaultsAction(kind, id, { month, label, date });
      if (!r.ok) { setError(r.error); return; }
      setD(r.data);
      setTo(""); setSuffix(r.data.suffix); setAmount(String(r.data.amount)); setPurpose(r.data.purpose);
      setMethod(r.data.method); setIssued(r.data.issued);
    } catch {
      setError(tt("読み込めませんでした。時間をおいて試してください", "Couldn't load. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  const amountNum = Number(amount.replace(/[,\s円¥]/g, ""));
  const amountOk = Number.isInteger(amountNum) && amountNum > 0;
  const url = d ? `/receipts/pdf?${new URLSearchParams({ kind, id, ...(month ? { month } : {}), ...(label ? { label } : {}), ...(date ? { d: date } : {}), to, suffix, amount: String(amountNum), purpose, method, issued })}` : "#";

  /** iPhone のホーム画面のアプリでは、開いたPDFに共有ボタンが出ない。ファイルにして共有シートを出す（出せない端末はダウンロード）。 */
  async function shareOrSave() {
    if (!d || !amountOk || !issued) return;
    setSharing(true); setError("");
    try {
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok) { setError(tt("PDFを作れませんでした。画面を読み込み直してください", "Couldn't make the PDF. Please reload the page.")); return; }
      const blob = await res.blob();
      const name = `領収書_${issued}_${(to || d.customerName).replace(/[\\/:*?"<>|\s]/g, "")}.pdf`;
      const file = new File([blob], name, { type: "application/pdf" });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        // 題名（title）は渡さない。渡すと LINE が、ファイルとは別にファイル名の文字も1通送る
        try { await nav.share({ files: [file] }); } catch { /* 閉じただけ */ }
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch {
      setError(tt("保存できませんでした。時間をおいて試してください", "Couldn't save. Please try again."));
    } finally {
      setSharing(false);
    }
  }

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
                  {d.customerName}　{d.dateLabel}　No. {d.number}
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
                <button type="button" onClick={shareOrSave} disabled={!amountOk || !issued || sharing}
                  className={cn("flex items-center justify-center gap-1.5 w-full rounded-xl py-2.5 font-semibold text-white",
                    amountOk && issued && !sharing ? "bg-gray-900 hover:bg-gray-700" : "bg-gray-300")}>
                  {sharing ? <Spinner size={14} /> : <Share size={14} />}{tt("保存・送る（LINE・メールなど）", "Save / send (LINE, email…)")}
                </button>
                <a href={amountOk && issued ? url : undefined} target="_blank" rel="noopener"
                  aria-disabled={!amountOk || !issued}
                  className={cn("flex items-center justify-center gap-1.5 w-full rounded-xl py-2 text-sm font-semibold border",
                    amountOk && issued ? "text-gray-700 border-gray-300 hover:bg-gray-50" : "text-gray-300 border-gray-200 pointer-events-none")}>
                  <ExternalLink size={13} />{tt("PDFを見る", "View PDF")}
                </a>
                <p className="text-xs text-gray-400">{tt("同じ入金・同じ請求書は、何度作っても同じ番号になります。", "The same payment or invoice always gets the same number.")}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
