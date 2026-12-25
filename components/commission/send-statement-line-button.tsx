"use client";

import { useState } from "react";
import { Check, Send } from "lucide-react";
import { cn } from "@/lib/cn";
import { STATEMENT_LINE_STATE_NOTE, type StatementLineState } from "@/lib/commission-statement-line";
import { sendCommissionStatementLineAction } from "@/app/(dashboard)/dashboard/commission-todo-actions";

function yen(n: number) {
  return `¥${n.toLocaleString("ja-JP")}`;
}

/**
 * コミッション明細を、その人の LINE に送るボタン（2026-12-25）。
 * 明細の一覧・1人ぶんの明細の画面で使う（ダッシュボードの箱は、印のボタンと並べるので自分で持っている）。
 * 送るのは「文＋明細の PDF を開くリンク」。送れたら「明細を送った」の印が付く。
 * 送れない人（LINE 未連携・ログインなし）は、理由を出すだけでボタンは出さない。
 */
export function SendStatementLineButton({ memberId, memberName, month, payable, state, sent, size = "sm", onSent }: {
  memberId: string;
  memberName: string;
  /** 対象月 YYYY-MM */
  month: string;
  payable: number;
  state: StatementLineState;
  /** もう「明細を送った」の印があるか */
  sent: boolean;
  size?: "sm" | "md";
  onSent?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(sent);
  const [error, setError] = useState<string | null>(null);

  if (state !== "ok") {
    return <span className="text-[11px] text-amber-700 whitespace-nowrap">{STATEMENT_LINE_STATE_NOTE[state]}</span>;
  }

  async function send() {
    if (busy) return;
    const monthLabel = `${Number(month.split("-")[1])}月分`;
    const again = done ? "（もう「送った」の印があります。もう一度送ります）" : "";
    if (!window.confirm(`${memberName}さんに、${monthLabel} ${yen(payable)} の明細を LINE で送りますか？${again}`)) return;
    setBusy(true); setError(null);
    const res = await sendCommissionStatementLineAction(memberId, month);
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    setDone(true);
    onSent?.();
  }

  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <button
        type="button" onClick={send} disabled={busy}
        className={cn(
          "inline-flex items-center gap-1.5 border font-bold whitespace-nowrap transition disabled:opacity-50",
          size === "md" ? "px-3.5 py-2.5 text-sm" : "px-2.5 py-1.5 text-xs",
          done ? "border-gray-300 bg-white text-gray-600" : "border-[var(--portal-navy)] bg-navy-900 text-white",
        )}
      >
        {done ? <Check size={size === "md" ? 16 : 12} /> : <Send size={size === "md" ? 16 : 12} />}
        {busy ? "送っています…" : done ? "LINE 送信済" : "LINE で送る"}
      </button>
      {error && <span className="text-[11px] text-red-700 max-w-[14rem] text-right">{error}</span>}
    </span>
  );
}
