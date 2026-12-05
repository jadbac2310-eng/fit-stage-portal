"use client";

import { useMemo, useState } from "react";
import { Search, AlertTriangle, ExternalLink } from "lucide-react";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { cn } from "@/lib/cn";
import { PageTitle } from "@/components/ui/page-title";
import { CustomerSendPanel } from "@/components/customer-send/customer-send-panel";
import { TrialFromConsent } from "./trial-from-consent";
import { DeleteConsent } from "./delete-consent";

/** 日本時間で「2026/11/30 14:05」の形にする（見る人の端末の時刻に左右されないように） */
function fmtDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
}

type Filter = "all" | "health";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all",    label: "すべて" },
  { key: "health", label: "持病・ケガなどの申告あり" },
];

export function ConsentsClient({ ready, records, trainers, isAdmin }: { ready: boolean; records: ConsentRecord[]; trainers: { id: string; name: string }[]; isAdmin: boolean }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const healthCount = useMemo(() => records.filter((r) => r.healthAnswer === "あり").length, [records]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return records.filter((r) => {
      if (filter === "health" && r.healthAnswer !== "あり") return false;
      if (!needle) return true;
      return [r.fullName, r.email, r.phoneNumber, r.form, r.healthDetail]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(needle));
    });
  }, [records, filter, q]);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <PageTitle
        title="同意の記録"
        sub="HPのフォームや同意ボタンで「健康状態・ケガ・個人情報の取り扱いに関する確認事項」に同意して送られた記録"
        right={
          <a
            href="https://www.fitstage.jp/consent/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 transition"
          >
            確認事項を見る <ExternalLink size={12} />
          </a>
        }
      />

      <div className="mb-3"><CustomerSendPanel initial="agree" /></div>

      {!ready ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-6">
          <p className="text-sm text-gray-700">
            記録をためる表がまだできていません。Supabase の SQL Editor で
            <code className="mx-1 px-1 py-0.5 rounded bg-gray-100 text-xs">20261130000001_consent_records.sql</code>
            を流すと、ここに出るようになります。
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
                placeholder="お名前・メール・フォームで検索"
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
                {f.label}
                {f.key === "all" && <span className="ml-1">{records.length}</span>}
                {f.key === "health" && <span className="ml-1">{healthCount}</span>}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
              <p className="text-sm text-gray-500">
                {records.length === 0 ? "まだ記録はありません。" : "条件に合う記録はありません。"}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {shown.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 text-sm">{r.fullName}</p>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                      {r.form}
                    </span>
                    {r.healthAnswer === "あり" && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
                        <AlertTriangle size={9} /> 申告あり
                      </span>
                    )}
                    {r.healthAnswer === "なし" && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        申告なし
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    同意した日時：{fmtDateTime(r.agreedAt)}
                    {r.consentVersion && <span className="ml-2">確認事項の版：{r.consentVersion}</span>}
                    {r.language === "en" && <span className="ml-2">英語のフォーム</span>}
                  </p>
                  {(r.email || r.phoneNumber) && (
                    <p className="text-xs text-gray-500 mt-0.5 break-all">
                      {[r.email, r.phoneNumber].filter(Boolean).join("／")}
                    </p>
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
                  <TrialFromConsent record={r} trainers={trainers} />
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
