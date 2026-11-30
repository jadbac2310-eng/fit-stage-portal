"use client";

import { useState } from "react";
import { Send, Copy, Check, ExternalLink, ChevronDown, MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * 初回の前に、お客様に送るリンクをここにまとめる（2026-11-30 尚樹「これってポータルにまとめてくれてる？」）。
 *
 * 送るのは「確認事項の同意のリンク」だけ（日本語・英語）。
 * LINE・WhatsApp で日程も健康状態も聞き終わっている方に送り、HPの確認事項のページ（?agree=1）で
 * お名前と電話番号を書いて「同意する」を押してもらう。届くと「同意の記録」に1件入り、管理者のLINEに知らせが来る。
 * 顧客・体験は、その記録の「体験レッスンを登録」から作る。
 *
 * 「初回フォーム」（/first-session/・/en/first-session/）は、同意のリンクと役目がかぶるのでやめた
 * （同日 尚樹「かぶってるならやめる」。HPの2ページは、開くと同意のページへ移る）。
 * 自分で体験を申し込む方は、HPの体験予約フォーム（店舗・出張）。入会する方は「入会申し込み」の「お客様にお渡しする」。
 * HPのURLを変えたら、ここも直す。
 */

type Lang = "ja" | "en";

const LINKS: Record<Lang, string> = {
  ja: "https://www.fitstage.jp/consent/?agree=1",
  en: "https://www.fitstage.jp/en/consent/?agree=1",
};

function message(lang: Lang, url: string) {
  return lang === "en"
    ? [
        "Before your first session, please read the page below.",
        "At the bottom, fill in your name and phone number and tap \"I agree\" (it takes about a minute).",
        url,
        "",
        "If you have any questions, just reply to this message.",
      ].join("\n")
    : [
        "初回の前に、下のページのご確認をお願いいたします。",
        "お読みいただき、いちばん下の欄にご記入のうえ「同意する」を押してください（1分ほどで終わります）。",
        url,
        "",
        "ご不明な点があれば、こちらにご返信ください。",
      ].join("\n");
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        });
      }}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition",
        done ? "bg-green-600 text-white" : "bg-gray-900 text-white hover:opacity-85",
      )}
    >
      {done ? <Check size={13} /> : <Copy size={13} />}
      {done ? "コピーしました" : label}
    </button>
  );
}

export function SendPanel() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>("ja");
  const url = LINKS[lang];
  const text = message(lang, url);
  const seg = (on: boolean) => cn(
    "flex-1 py-2 rounded-lg text-xs font-semibold transition border",
    on ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200",
  );
  const ghost = "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white border border-gray-200 text-gray-700 hover:border-gray-300 transition";

  return (
    <div className="bg-white rounded-2xl border border-gray-200 mb-3 overflow-hidden">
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
          <p className="font-semibold text-gray-900 text-sm">初回の前に、お客様に送る</p>
          <p className="text-xs text-gray-500 mt-0.5">確認事項の同意のリンクと文面（日本語／English）</p>
        </div>
        <ChevronDown size={16} className={cn("text-gray-400 transition flex-shrink-0", open && "rotate-180")} />
      </button>

      {open && (
        <div className="border-t border-gray-100 p-4 bg-gray-50/60">
          <div className="flex gap-1.5 mb-3 max-w-xs" role="group" aria-label="言語">
            <button type="button" onClick={() => setLang("ja")} aria-pressed={lang === "ja"} className={seg(lang === "ja")}>日本語</button>
            <button type="button" onClick={() => setLang("en")} aria-pressed={lang === "en"} className={seg(lang === "en")}>English</button>
          </div>

          <p className="text-[11px] text-gray-600 leading-relaxed mb-3">
            LINE・WhatsApp で日程も健康状態も聞き終わっている方に送ります。お名前と電話番号を書いて「同意する」を押してもらうと、この画面に1件入り、LINEに知らせが来ます。届いた記録の「体験レッスンを登録」から、顧客と体験を作れます。
          </p>

          <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1">リンク</p>
          <p className="text-xs text-gray-700 break-all bg-white border border-gray-200 rounded-xl px-3 py-2 mb-3" data-send-url>{url}</p>

          <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1">文面</p>
          <p className="text-xs text-gray-700 whitespace-pre-wrap break-words bg-white border border-gray-200 rounded-xl px-3 py-2 mb-3" data-send-message>{text}</p>

          <div className="grid grid-cols-2 gap-2">
            <CopyButton text={url} label="リンクをコピー" />
            <CopyButton text={text} label="文面をコピー" />
            {lang === "en" ? (
              <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
                <MessageCircle size={13} /> WhatsApp
              </a>
            ) : (
              <a href={`https://line.me/R/share?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
                <MessageCircle size={13} /> LINEで送る
              </a>
            )}
            <a href={url} target="_blank" rel="noopener noreferrer" className={ghost}>
              <ExternalLink size={13} /> ページを開く
            </a>
          </div>

          <p className="text-[11px] text-gray-500 leading-relaxed mt-3">
            自分で体験を申し込む方は、HPの体験予約フォームから（店舗・出張）。入会する方（回数券などで続ける方）には、「入会申し込み」の「お客様にお渡しする」から入会フォームを渡してください。
          </p>
        </div>
      )}
    </div>
  );
}
