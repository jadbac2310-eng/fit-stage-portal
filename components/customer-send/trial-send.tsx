"use client";

import { useEffect, useState } from "react";
import { getMySendCode } from "./actions";
import { Copy, Check, ExternalLink, MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";

/**
 * 体験の前に、お客様に送るリンクをここにまとめる。
 * （2026-11-30 尚樹「これってポータルにまとめてくれてる？」で作り、
 *   2026-12-05 尚樹「LINE・WhatsAppで日程が決まっている人と、何も決まっていない人で送るものが違うのを、ポータルからみんなが分かるように」で2つに分けた）
 *
 * ① LINE・WhatsApp で日程が決まっている人 → 確認事項の同意のリンク（日本語・英語）。
 *    HPの確認事項のページ（?agree=1）で、お名前と電話番号を書いて「同意する」を押してもらう。
 *    届くと「同意の記録」に1件入り、管理者のLINEに知らせが来る。顧客・体験は、その記録の「体験レッスンを登録」から作る。
 * ② まだ何も決まっていない人 → HPの体験予約フォーム（店舗・出張）。日程の希望・健康状態・同意まで1つで入り、
 *    顧客と体験はポータルに自動でできる（①はいらない）。英語のフォーム（/en/reserve/）も 2026-12-19 に足した
 *    （尚樹「たしてよい」）。英語のフォームから来ると、サムに知らせが行き、顧客に英語の料金が付く。
 *
 * 入会する方（回数券などで続ける方）は「入会申し込み」の「お客様にお渡しする」。
 * HPのURL（/consent/?agree=1・/en/consent/?agree=1・/store/reserve/・/en/reserve/・?store=onsite）を変えたら、ここも直す。
 */

export type TrialCase = "agree" | "reserve";
type Case = TrialCase;
type Lang = "ja" | "en";
type Place = "store" | "onsite";

const CONSENT: Record<Lang, string> = {
  ja: "https://www.fitstage.jp/consent/?agree=1",
  en: "https://www.fitstage.jp/en/consent/?agree=1",
};
const RESERVE: Record<Lang, Record<Place, string>> = {
  ja: {
    store: "https://www.fitstage.jp/store/reserve/",
    onsite: "https://www.fitstage.jp/store/reserve/?store=onsite",
  },
  en: {
    store: "https://www.fitstage.jp/en/reserve/",
    onsite: "https://www.fitstage.jp/en/reserve/?store=onsite",
  },
};

function consentMessage(lang: Lang, url: string) {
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

function reserveMessage(lang: Lang, url: string) {
  if (lang === "en") return [
    "You can book a trial session using the form below.",
    "It covers your preferred dates and a short health check (it takes a few minutes).",
    url,
    "",
    "If you have any questions, just reply to this message.",
  ].join("\n");
  return [
    "体験レッスンは、下のフォームからお申し込みいただけます。",
    "ご希望の日時と、健康状態の確認までまとめてご入力いただけます（数分で終わります）。",
    url,
    "",
    "ご不明な点があれば、こちらにご返信ください。",
  ].join("\n");
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const t = makeT(useLang());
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
      {done ? t("コピーしました", "Copied") : label}
    </button>
  );
}

export function TrialSendBody({ kind }: { kind: Case }) {
  const uiLang = useLang();
  const t = makeT(uiLang);
  // 送るリンクの言語。ポータルを英語で使っている人は、最初から English を選んでおく
  const [lang, setLang] = useState<Lang>(uiLang === "en" ? "en" : "ja");
  const [place, setPlace] = useState<Place>("onsite");

  // 同意のリンクには、送った人の印（&s=…）を付ける。届いたら、その人と管理者にだけ LINE が行く（2026-12-05）
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (kind !== "agree") return;
    let alive = true;
    getMySendCode().then((c) => { if (alive) setCode(c); }).catch(() => {});
    return () => { alive = false; };
  }, [kind]);

  const url = kind === "agree" ? (code ? `${CONSENT[lang]}&s=${code}` : CONSENT[lang]) : RESERVE[lang][place];
  const text = kind === "agree" ? consentMessage(lang, url) : reserveMessage(lang, url);
  const useWhatsApp = lang === "en";

  const seg = (on: boolean) => cn(
    "flex-1 py-2 rounded-lg text-xs font-semibold transition border",
    on ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200",
  );
  const ghost = "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white border border-gray-200 text-gray-700 hover:border-gray-300 transition";

  return (
    <div>
      <div className="flex gap-1.5 mb-3 max-w-xs" role="group" aria-label={t("言語", "Language")}>
        <button type="button" onClick={() => setLang("ja")} aria-pressed={lang === "ja"} className={seg(lang === "ja")}>日本語</button>
        <button type="button" onClick={() => setLang("en")} aria-pressed={lang === "en"} className={seg(lang === "en")}>English</button>
      </div>
      {kind === "agree" ? (
        <>
          <p className="text-[11px] text-gray-600 leading-relaxed mb-3">
            {t("健康状態・ケガ・個人情報の確認ページです。お客様はお名前と電話番号を書いて「同意する」を押すだけ（1分ほど）。届くと「同意の記録」に1件入り、あなたと管理者のLINEに知らせが来ます。届いた記録の「体験レッスンを登録」から、顧客と体験を作れます。",
              "A page about health, injuries and personal data. The customer just writes their name and phone number and taps \"I agree\" (about a minute). It then appears in Consent records and you and the admins get a LINE message. Press \"Register trial\" on that record to create the client and the trial.")}
          </p>
        </>
      ) : (
        <>
          <div className="flex gap-1.5 mb-3 max-w-xs" role="group" aria-label={t("受け方", "Where")}>
            <button type="button" onClick={() => setPlace("onsite")} aria-pressed={place === "onsite"} className={seg(place === "onsite")}>{t("出張", "On-site")}</button>
            <button type="button" onClick={() => setPlace("store")} aria-pressed={place === "store"} className={seg(place === "store")}>{t("店舗", "Studio")}</button>
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed mb-3">
            {t("日程の希望・健康状態・同意まで、このフォーム1つで入ります（①はいりません）。送られると、顧客と体験がポータルに自動でできます。",
              "Preferred dates, health check and consent all go in this one form (no need for ①). Once sent, the client and the trial are created in the portal automatically.")}
            {lang === "en" && (
              <span className="block mt-1 font-semibold text-amber-700">{t("英語のフォームです。届くとサムさんにも知らせが行き、英語の料金（出張の体験 1名 11,000円）で登録されます。", "This is the English form. Sam is notified, and the client is registered with English prices (on-site trial ¥11,000 for 1 person).")}</span>
            )}
          </p>
        </>
      )}

      <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1">{t("リンク", "Link")}</p>
      <p className="text-xs text-gray-700 break-all bg-white border border-gray-200 rounded-xl px-3 py-2 mb-3" data-send-url>{url}</p>

      <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1">{t("文面の例（自分の言葉で送ってもOK）", "Example message (your own words are fine)")}</p>
      <p className="text-xs text-gray-700 whitespace-pre-wrap break-words bg-white border border-gray-200 rounded-xl px-3 py-2 mb-3" data-send-message>{text}</p>

      <div className="grid grid-cols-2 gap-2">
        <CopyButton text={url} label={t("リンクをコピー", "Copy link")} />
        <CopyButton text={text} label={t("文面をコピー", "Copy message")} />
        {useWhatsApp ? (
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
            <MessageCircle size={13} /> WhatsApp
          </a>
        ) : (
          <a href={`https://line.me/R/share?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
            <MessageCircle size={13} /> {t("LINEで送る", "Send on LINE")}
          </a>
        )}
        <a href={url} target="_blank" rel="noopener noreferrer" className={ghost}>
          <ExternalLink size={13} /> {t("ページを開く", "Open page")}
        </a>
      </div>
    </div>
  );
}
