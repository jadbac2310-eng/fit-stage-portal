"use client";

import { useState } from "react";
import { Send, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { TrialSendBody } from "./trial-send";
import { JoinHandoutBody } from "./join-handout";
import { StoreLineBody } from "./store-line";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";

/**
 * 「お客様に送る」。お客様に送るリンクを1か所にまとめたもの（2026-12-05 尚樹「ポータルの整理、ぜんぶ」）。
 *
 * それまでは、体験の前のリンクが「同意の記録」、入会フォームが「入会申し込み」と別の画面にあり、
 * サムが「日程が決まっている人に何を送るか」を見つけられなかった。
 * 体験レッスン・同意の記録・入会申し込みの3画面に同じものを置く（ダッシュボードにも置いたが、同日 尚樹「トップにはいらん」で外した）。
 * 左のメニュー「お客さま」のいちばん上にも、これだけの画面「お客様に送る」（/send）がある（同日 尚樹「メニューに入れた方がわかりやすくない？」）。
 *
 * ① 日程が決まっていて、目的・体の状態も聞いた → 確認事項の同意のリンク（trial-send.tsx）
 * ② 日程は決まったが、目的などはまだ聞いていない → カウンセリングシート（同意込み。trial-send.tsx。2026-12-24）
 * ③ まだ何も決まっていない → HPの体験予約フォーム（trial-send.tsx）
 * ④ 体験のあと、入会する → 入会フォーム4枚のQR・リンク（join-handout.tsx）
 * ⑤ 店舗のLINEを友だち追加してもらう → QR・リンク（store-line.tsx。2026-12-09）
 * HPのURLを変えたら、trial-send.tsx・join-handout.tsx を直す。
 */

export type SendChoice = "agree" | "sheet" | "reserve" | "join" | "line";

// 英語に切り替えている人には英語で出す（2026-12-05 尚樹「ここも英語の時は英語にできない？」）
const CHOICES: { id: SendChoice; title: string; titleEn: string; sub: string; subEn: string }[] = [
  { id: "agree",   title: "① 日程も目的も聞いた人",     titleEn: "① Date and goals already heard", sub: "→ 同意のリンク",                          subEn: "→ Consent link" },
  { id: "sheet",   title: "② 日程だけ決まった人",       titleEn: "② Only the date is decided",     sub: "目的はまだ → カウンセリングシート（同意込み）", subEn: "Goals not heard yet → counseling sheet (with consent)" },
  { id: "reserve", title: "③ まだ何も決まっていない人", titleEn: "③ Nothing decided yet",   sub: "→ 体験予約フォーム",                      subEn: "→ Trial booking form" },
  { id: "join",    title: "④ 体験のあと、入会する人",   titleEn: "④ Joining after the trial", sub: "→ 入会フォーム（QR・リンク）",          subEn: "→ Membership form (QR / link)" },
  { id: "line",    title: "⑤ 店舗のLINEを追加してもらう", titleEn: "⑤ Add the studio LINE",   sub: "→ 友だち追加のQR・リンク",               subEn: "→ Add-friend QR / link" },
];

export function CustomerSendPanel({
  initial,
  defaultOpen = false,
  bare = false,
}: {
  initial?: SendChoice;
  defaultOpen?: boolean;
  /** 開け閉めの見出しを出さず、中身だけを出す（/send の画面用） */
  bare?: boolean;
}) {
  const lang = useLang();
  const t = makeT(lang);
  const en = lang === "en";
  const [open, setOpen] = useState(defaultOpen);
  const [choice, setChoice] = useState<SendChoice | null>(initial ?? null);

  const choiceBtn = (on: boolean) => cn(
    "text-left rounded-xl border px-3 py-2.5 transition",
    on ? "bg-amber-50 border-amber-300 ring-1 ring-amber-300" : "bg-white border-gray-200 hover:border-gray-300",
  );

  const body = (
    <>
      <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1.5">{t("どのお客様ですか？", "Which customer?")}</p>
      <div className="grid gap-2 grid-cols-2 lg:grid-cols-5 mb-4" role="group" aria-label={t("お客様の状況", "Customer situation")}>
        {CHOICES.map((c) => (
          <button key={c.id} type="button" onClick={() => setChoice(c.id)} aria-pressed={choice === c.id} className={choiceBtn(choice === c.id)}>
            <span className="block text-xs font-semibold text-gray-900">{en ? c.titleEn : c.title}</span>
            <span className="block text-[11px] text-gray-500 mt-0.5">{en ? c.subEn : c.sub}</span>
          </button>
        ))}
      </div>

      {choice === "agree" && <TrialSendBody key="agree" kind="agree" />}
      {choice === "sheet" && <TrialSendBody key="sheet" kind="sheet" />}
      {choice === "reserve" && <TrialSendBody key="reserve" kind="reserve" />}
      {choice === "join" && <JoinHandoutBody />}
      {choice === "line" && <StoreLineBody />}
      {!choice && <p className="text-xs text-gray-500">{t("上から選ぶと、送るリンクと文面が出ます。", "Pick one above to get the link and message.")}</p>}
    </>
  );

  if (bare) {
    return <div className="bg-white rounded-2xl border border-gray-200 p-4" data-customer-send>{body}</div>;
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden" data-customer-send>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50 transition"
      >
        <div className="w-9 h-9 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
          <Send size={17} className="text-amber-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 text-sm">{t("お客様に送る", "Send to customer")}</p>
          <p className="text-xs text-gray-500 mt-0.5">{t("体験の前・入会のときに送るリンク、店舗のLINEのQR", "Links to send before a trial or when joining, and the studio LINE QR")}</p>
        </div>
        <ChevronDown size={16} className={cn("text-gray-400 transition flex-shrink-0", open && "rotate-180")} />
      </button>

      {open && (
        <div className="border-t border-gray-100 p-4 bg-gray-50/60">
          {body}
        </div>
      )}
    </div>
  );
}
