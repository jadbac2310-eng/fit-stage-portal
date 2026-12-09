"use client";

import { useState } from "react";
import NextImage from "next/image";
import { Copy, Check, ExternalLink, MessageCircle, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";
import { STORE_LINE_URL } from "@/lib/trial-confirm-mail";

/**
 * 店舗のLINE（公式アカウント @372zzede）を友だち追加してもらう（2026-12-09 尚樹「店舗ライン追加のQR。これもポータルからできるように」）。
 *
 * QRは尚樹が送ってくれた画像そのもの（public/line-qr/store-line.png。中身は https://lin.ee/vF5veI5）。
 * 送るリンクは確定メールと同じ STORE_LINE_URL（lin.ee/XkPbVRr）。どちらも同じアカウントで、
 * LINE の集計で「QRから」「URLから」に分かれるだけ（2026-12-09 に転送先を確かめた）。
 * 「大きく出す」で画面いっぱいにQRを出し、店頭でお客様のスマホで読んでもらう。
 */

const QR_SRC = "/line-qr/store-line.png";

function messageJa(url: string) {
  return [
    "FIT STAGE 店舗のLINEです。",
    "ご予約の変更・ご質問は、こちらからお気軽にどうぞ。",
    url,
  ].join("\n");
}

function messageEn(url: string) {
  return [
    "This is the LINE account of FIT STAGE studios.",
    "Feel free to message us here to change a booking or ask anything.",
    url,
  ].join("\n");
}

export function StoreLineBody() {
  const lang = useLang();
  const t = makeT(lang);
  const en = lang === "en";
  const [big, setBig] = useState(false);
  const [copied, setCopied] = useState<"" | "link" | "msg">("");
  const message = en ? messageEn(STORE_LINE_URL) : messageJa(STORE_LINE_URL);

  const copy = (text: string, which: "link" | "msg") => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(which);
      setTimeout(() => setCopied(""), 1600);
    });
  };
  const dark = (on: boolean) => cn(
    "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition",
    on ? "bg-green-600 text-white" : "bg-gray-900 text-white hover:opacity-85",
  );
  const ghost = "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white border border-gray-200 text-gray-700 hover:border-gray-300 transition";

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="bg-white p-3 rounded-xl border border-gray-200 self-start">
          <button type="button" onClick={() => setBig(true)} className="block" aria-label={t("QRを大きく出す", "Show QR full screen")}>
            <NextImage src={QR_SRC} alt={t("店舗のLINEの友だち追加QRコード", "QR code to add the studio LINE account")} width={148} height={148} unoptimized className="block w-[148px] h-[148px]" />
          </button>
          <p className="text-[11px] text-gray-500 text-center mt-2">{t("店舗のLINE（3店舗共通）", "Studio LINE (all 3 studios)")}</p>
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <div>
            <p className="text-[11px] font-semibold text-gray-400 tracking-wide mb-1">{t("友だち追加のリンク", "Add-friend link")}</p>
            <p className="text-xs text-gray-700 break-all bg-white border border-gray-200 rounded-xl px-3 py-2">{STORE_LINE_URL}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setBig(true)} className={cn(dark(false), "col-span-2 py-2.5")}>
              <Maximize2 size={13} /> {t("QRを大きく出す（店頭で読んでもらう）", "Show QR full screen (scan at the studio)")}
            </button>
            <button type="button" onClick={() => copy(STORE_LINE_URL, "link")} className={dark(copied === "link")}>
              {copied === "link" ? <Check size={13} /> : <Copy size={13} />}
              {copied === "link" ? t("コピーしました", "Copied") : t("リンクをコピー", "Copy link")}
            </button>
            <button type="button" onClick={() => copy(message, "msg")} className={dark(copied === "msg")}>
              {copied === "msg" ? <Check size={13} /> : <Copy size={13} />}
              {copied === "msg" ? t("コピーしました", "Copied") : t("文面をコピー", "Copy message")}
            </button>
            {en ? (
              <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
                <MessageCircle size={13} /> WhatsApp
              </a>
            ) : (
              <a href={`https://line.me/R/share?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={ghost}>
                <MessageCircle size={13} /> LINEで送る
              </a>
            )}
            <a href={STORE_LINE_URL} target="_blank" rel="noopener noreferrer" className={ghost}>
              <ExternalLink size={13} /> {t("リンクを開く", "Open link")}
            </a>
          </div>

          <p className="text-[11px] text-gray-500 leading-relaxed">
            {t(
              "店頭では「QRを大きく出す」を押して、お客様のスマホのカメラかLINEのQR読み取りで読んでもらってください。出張のお客様のLINEは別のアカウントです。",
              "At the studio, tap \"Show QR full screen\" and have the customer scan it with their camera or LINE's QR reader. On-site customers use a different LINE account.",
            )}
          </p>
        </div>
      </div>

      {big && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center p-6" role="dialog" aria-modal="true" onClick={() => setBig(false)}>
          <button type="button" onClick={() => setBig(false)} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center" aria-label={t("閉じる", "Close")}>
            <X size={20} />
          </button>
          <p className="text-base font-bold text-gray-900 mb-1">FIT STAGE</p>
          <p className="text-sm text-gray-600 mb-5">{t("店舗のLINEを友だち追加", "Add our studio on LINE")}</p>
          <NextImage src={QR_SRC} alt={t("店舗のLINEの友だち追加QRコード", "QR code to add the studio LINE account")} width={540} height={540} unoptimized className="w-[min(80vw,60vh)] h-auto" />
          <p className="text-xs text-gray-500 mt-5">{t("カメラかLINEのQR読み取りで読んでください", "Scan with your camera or LINE")}</p>
        </div>
      )}
    </div>
  );
}
