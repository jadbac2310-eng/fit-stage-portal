"use client";

import { useT } from "@/components/i18n/lang-provider";
import { Skeleton } from "@/components/ui/skeleton";

/** Gmail・LINE から取り込むあいだ（数秒かかることがある）の骨組み */
export default function PipelineLoading() {
  const t = useT();
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="mb-3 flex items-center gap-2">
        <span aria-hidden className="w-1.5 h-6 bg-[var(--portal-navy)]" />
        <span className="text-lg font-bold text-gray-900">{t("応募者・新規のお客さま", "Applicants & new clients")}</span>
      </div>
      <p className="text-xs text-gray-500 mb-3">{t("Gmail・公式LINEから更新しています…（数秒かかります）", "Updating from Gmail and LINE… (this takes a few seconds)")}</p>
      <div className="bg-white border border-[var(--portal-line)] divide-y divide-[var(--portal-line)]">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="px-3 py-3 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
