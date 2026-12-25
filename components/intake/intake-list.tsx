"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, HeartPulse, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";
import { tabsWrap, tabButton, tabCount } from "@/components/ui/page-title";
import { INTAKE_KIND_LABEL, type IntakeEntry, type IntakeKind } from "@/lib/intake";

/**
 * お客様が書いたもの（体験予約・同意・入会申込）の一覧（2026-12-09 尚樹）。
 * 「お客様の記入」（/intake）と、顧客のページ（その人の分だけ）の両方で使う。
 * 1行＝1回の送信。押すと中身が開く。
 */
export function IntakeList({
  entries, withFilters = true, withName = true, openFirst = false,
}: {
  entries: IntakeEntry[];
  /** 種類のタブと検索を出す（/intake） */
  withFilters?: boolean;
  /** 名前と「顧客を開く」を出す（顧客のページでは出さない） */
  withName?: boolean;
  /** いちばん上の1件を最初から開いておく */
  openFirst?: boolean;
}) {
  const lang = useLang();
  const t = makeT(lang);
  const [kind, setKind] = useState<IntakeKind | "all" | "todo">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openFirst && entries[0] ? `${entries[0].kind}-${entries[0].id}` : null);

  const counts = useMemo(() => ({
    all: entries.length,
    todo: entries.filter((e) => e.todo && e.todo !== "キャンセル" && e.todo !== "Cancelled").length,
    trial: entries.filter((e) => e.kind === "trial").length,
    consent: entries.filter((e) => e.kind === "consent").length,
    application: entries.filter((e) => e.kind === "application").length,
  }), [entries]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/[\s　]/g, "");
    return entries.filter((e) => {
      if (kind === "todo" && !(e.todo && e.todo !== "キャンセル" && e.todo !== "Cancelled")) return false;
      if (kind !== "all" && kind !== "todo" && e.kind !== kind) return false;
      if (!needle) return true;
      const hay = [e.name, e.summary, ...e.items.map((i) => i.value)].join(" ").toLowerCase().replace(/[\s　]/g, "");
      return hay.includes(needle);
    });
  }, [entries, kind, q]);

  const tabs: [typeof kind, string, number][] = [
    ["all", t("すべて", "All"), counts.all],
    ["todo", t("やること", "To do"), counts.todo],
    ["trial", t("体験予約", "Trial"), counts.trial],
    ["consent", t("同意", "Consent"), counts.consent],
    ["application", t("入会申込", "Application"), counts.application],
  ];

  return (
    <div>
      {withFilters && (
        <div className="space-y-2.5 mb-3">
          <div className={cn(tabsWrap, "overflow-x-auto")}>
            {tabs.map(([k, label, n]) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={cn(tabButton(kind === k, "sm"), "whitespace-nowrap")}>
                {label}<span className={tabCount(kind === k)}>{n}</span>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 px-3 py-2 bg-white border border-[var(--portal-line)] rounded-xl">
            <Search size={15} className="text-gray-400 flex-shrink-0" />
            <input value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder={t("名前・電話・中身で探す", "Search name, phone, content")}
              className="flex-1 min-w-0 text-sm bg-transparent outline-none" />
          </label>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="text-sm text-gray-400 px-1 py-6 text-center">{t("ありません", "Nothing here")}</p>
      ) : (
        <ul className="divide-y divide-[var(--portal-line)] border border-[var(--portal-line)] bg-white rounded-xl overflow-hidden">
          {shown.map((e) => {
            const key = `${e.kind}-${e.id}`;
            const isOpen = open === key;
            const k = INTAKE_KIND_LABEL[e.kind];
            return (
              <li key={key}>
                <button type="button" onClick={() => setOpen(isOpen ? null : key)}
                  className="w-full text-left px-3 py-2.5 hover:bg-gray-50 flex items-start gap-2.5">
                  <span className="w-[4.5rem] flex-shrink-0 text-[11px] text-gray-500 tabular-nums leading-tight pt-0.5">{receivedLabel(e.at, lang)}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", k.cls)}>{lang === "en" ? k.en : k.ja}</span>
                      {withName && <span className="text-sm font-bold text-gray-900">{e.name}</span>}
                      {e.health && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                          <HeartPulse size={11} /> {t("健康の申告あり", "Health note")}
                        </span>
                      )}
                      {e.todo && <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">{e.todo}</span>}
                    </span>
                    {e.summary && <span className="block text-xs text-gray-500 mt-0.5 truncate">{e.summary}</span>}
                  </span>
                  <ChevronDown size={16} className={cn("flex-shrink-0 text-gray-400 mt-0.5 transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="px-3 pb-3 bg-gray-50/60 border-t border-[var(--portal-line)]">
                    <dl className="divide-y divide-gray-100 text-sm">
                      {e.items.map((it, i) => (
                        <div key={i} className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5">
                          <dt className="text-xs text-gray-500 pt-0.5">{it.label}</dt>
                          <dd className="text-gray-900 whitespace-pre-wrap [overflow-wrap:anywhere]">{it.value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {withName && e.customerId && (
                        <Link href={`/master/customers/${e.customerId}`} className="text-xs font-semibold text-blue-700 border border-blue-200 bg-white rounded-lg px-2.5 py-1.5 hover:bg-blue-50">
                          {t("このお客様のまとめを開く", "Open this customer")} →
                        </Link>
                      )}
                      {e.kind === "consent" && (
                        <Link href="/master/consents" className="text-xs font-semibold text-gray-700 border border-gray-200 bg-white rounded-lg px-2.5 py-1.5 hover:bg-gray-50">
                          {e.todo ? t("同意の記録で体験レッスンを登録", "Register the trial in Consent records") : t("同意の記録の画面へ", "Consent records")} →
                        </Link>
                      )}
                      {e.kind === "application" && (
                        <Link href="/master/applications" className="text-xs font-semibold text-gray-700 border border-gray-200 bg-white rounded-lg px-2.5 py-1.5 hover:bg-gray-50">
                          {t("入会申し込みの画面へ（対応済みにする）", "Applications (mark as done)")} →
                        </Link>
                      )}
                      {e.kind === "trial" && (
                        <Link href={`/schedule/${e.id}`} className="text-xs font-semibold text-gray-700 border border-gray-200 bg-white rounded-lg px-2.5 py-1.5 hover:bg-gray-50">
                          {t("この体験レッスンを開く", "Open this trial")} →
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function receivedLabel(iso: string, lang: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString(lang === "en" ? "en-US" : "ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short" });
  const time = d.toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
  return `${date}\n${time}`.replace("\n", " ");
}
