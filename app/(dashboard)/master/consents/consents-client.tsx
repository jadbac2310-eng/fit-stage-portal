"use client";

import { parseTrialNote } from "@/lib/trial-note";
import { useMemo, useState } from "react";
import { Search, AlertTriangle, ExternalLink } from "lucide-react";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { cn } from "@/lib/cn";
import { PageTitle } from "@/components/ui/page-title";
import { CustomerSendPanel } from "@/components/customer-send/customer-send-panel";
import { TrialFromConsent } from "./trial-from-consent";
import { DeleteConsent } from "./delete-consent";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, type Lang } from "@/lib/i18n";

/** 日本時間で「2026/11/30 14:05」の形にする（見る人の端末の時刻に左右されないように） */
function fmtDateTime(iso: string, lang: Lang = "ja") {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
}

type Filter = "all" | "health";

const FILTERS: { key: Filter; label: string; labelEn: string }[] = [
  { key: "all",    label: "すべて", labelEn: "All" },
  { key: "health", label: "持病・ケガなどの申告あり", labelEn: "Health issues reported" },
];

/** フォームの名前（データとして届く日本語）を英語の画面で見せる名前。知らないものはそのまま */
const FORM_EN: Record<string, string> = {
  "確認事項のページ（同意ボタン）": "Consent page (agree button)",
  "カウンセリングシート（同意ボタン）": "Counseling sheet (with consent)",
  "体験予約": "Trial booking",
  "体験予約（店舗）": "Trial booking (studio)",
  "体験予約（出張）": "Trial booking (on-site)",
  "入会・店舗（日本語フォーム）": "Join · studio (Japanese form)",
  "入会・店舗（英語フォーム）": "Join · studio (English form)",
  "入会・出張（日本語フォーム）": "Join · on-site (Japanese form)",
  "入会・出張（英語フォーム）": "Join · on-site (English form)",
  "入会": "Join",
};

/** 同意の記録につなげる体験の候補（page.tsx で作る） */
export interface LinkableTrial {
  id: string;
  scheduledAt: string;
  customerName: string;
  mainLinked: boolean;
  pairName?: string;
  pairLinked?: boolean;
  trainerName: string;
  location: string;
}

export function ConsentsClient({ ready, records, trainers, isAdmin, stores = [], trials = [], suggest = {}, meId = "", focusId = "" }: { ready: boolean; records: ConsentRecord[]; trainers: { id: string; name: string }[]; isAdmin: boolean; stores?: { id: string; name: string }[]; trials?: LinkableTrial[]; suggest?: Record<string, string>; meId?: string; focusId?: string }) {
  const lang = useLang();
  const tt = makeT(lang);
  // LINE の知らせから開いたときは、その1件だけ（「すべての記録を見る」で戻る）
  const [focus, setFocus] = useState(focusId);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const healthCount = useMemo(() => records.filter((r) => r.healthAnswer === "あり").length, [records]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return records.filter((r) => {
      if (focus) return r.id === focus;
      if (filter === "health" && r.healthAnswer !== "あり") return false;
      if (!needle) return true;
      return [r.fullName, r.email, r.phoneNumber, r.form, r.healthDetail, r.counseling]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(needle));
    });
  }, [records, filter, q, focus]);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <PageTitle
        title={tt("同意の記録", "Consent records")}
        sub={tt("HPのフォームや同意ボタンで「健康状態・ケガ・個人情報の取り扱いに関する確認事項」に同意して送られた記録", "Records sent when someone agreed to the health, injury and privacy terms on a website form or the agree button")}
        right={
          <a
            href="https://www.fitstage.jp/consent/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 transition"
          >
            {tt("確認事項を見る", "View the terms")} <ExternalLink size={12} />
          </a>
        }
      />

      {focus ? (
        <div className="mb-3 flex items-center justify-between gap-2 border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-gray-700">
          <span>{tt("LINE の知らせの記録だけを出しています。", "Showing only the record from the LINE notice.")}</span>
          <button type="button" onClick={() => setFocus("")} className="font-semibold text-blue-700 hover:underline">{tt("すべての記録を見る", "Show all records")}</button>
        </div>
      ) : (
        <div className="mb-3"><CustomerSendPanel initial="agree" /></div>
      )}

      {!ready ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-6">
          <p className="text-sm text-gray-700">
            {tt("記録をためる表がまだできていません。Supabase の SQL Editor で", "The table for these records doesn't exist yet. Run")}
            <code className="mx-1 px-1 py-0.5 rounded bg-gray-100 text-xs">20261130000001_consent_records.sql</code>
            {tt("を流すと、ここに出るようになります。", "in the Supabase SQL Editor and records will show here.")}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off" placeholder={tt("お名前・メール・フォームで検索", "Search name, email, form")}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-blue-300"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 mb-3 flex-wrap">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium transition",
                  filter === f.key
                    ? "bg-gray-900 text-white"
                    : "bg-white text-gray-500 border border-gray-200 hover:border-gray-300"
                )}
              >
                {tt(f.label, f.labelEn)}
                {f.key === "all" && <span className="ml-1">{records.length}</span>}
                {f.key === "health" && <span className="ml-1">{healthCount}</span>}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
              <p className="text-sm text-gray-500">
                {records.length === 0 ? tt("まだ記録はありません。", "No records yet.") : tt("条件に合う記録はありません。", "No matching records.")}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {shown.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 text-sm">{r.fullName}</p>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                      {lang === "en" ? FORM_EN[r.form] ?? r.form : r.form}
                    </span>
                    {r.healthAnswer === "あり" && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                        <AlertTriangle size={9} /> {tt("申告あり", "Health issues")}
                      </span>
                    )}
                    {r.healthAnswer === "なし" && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        {tt("申告なし", "No health issues")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {tt("同意した日時：", "Agreed: ")}{fmtDateTime(r.agreedAt, lang)}
                    {r.consentVersion && <span className="ml-2">{tt("確認事項の版：", "Terms version: ")}{r.consentVersion}</span>}
                    {r.language === "en" && <span className="ml-2">{tt("英語のフォーム", "English form")}</span>}
                  </p>
                  {(r.email || r.phoneNumber || r.dateOfBirth) && (
                    <p className="text-xs text-gray-500 mt-0.5 break-all">
                      {[r.dateOfBirth ? tt(`生年月日 ${r.dateOfBirth}`, `Born ${r.dateOfBirth}`) : null, r.email, r.phoneNumber].filter(Boolean).join(tt("／", " / "))}
                    </p>
                  )}
                  {r.counseling && (
                    <dl className="mt-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-xs space-y-1" data-counseling>
                      <p className="text-[10px] font-semibold text-sky-700 tracking-wide">{tt("カウンセリングシート", "Counseling sheet")}</p>
                      {parseTrialNote(r.counseling).items.map((it, i) => (
                        <div key={i} className="flex gap-2">
                          <dt className="text-gray-500 flex-shrink-0 w-28">{it.label}</dt>
                          <dd className="text-gray-800 whitespace-pre-wrap break-words min-w-0">{it.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {r.healthDetail && (
                    <p
                      className={cn(
                        "text-sm text-gray-800 mt-2 whitespace-pre-wrap break-words rounded-xl px-3 py-2 border",
                        r.healthAnswer === "あり" ? "bg-amber-50 border-amber-100" : "bg-gray-50 border-gray-100"
                      )}
                    >
                      {r.healthDetail}
                    </p>
                  )}
                  <TrialFromConsent record={r} trainers={trainers} stores={stores} trials={trials} suggest={suggest[r.id]} meId={meId} autoOpen={r.id === focus} />
                  {isAdmin && <DeleteConsent record={r} />}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
