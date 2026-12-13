"use client";

import { useT } from "@/components/i18n/lang-provider";
import { Skeleton } from "@/components/ui/skeleton";

/** Gmail から読むあいだ（数秒かかることがある）の骨組み */
export default function MailInboxLoading() {
  const t = useT();
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <div className="mb-3 flex items-center gap-2">
        <span aria-hidden className="w-1.5 h-6 bg-[var(--portal-navy)]" />
        <span className="text-lg font-bold text-gray-900">{t("メールの受信箱", "Mail inbox")}</span>
      </div>
      <p className="text-xs text-gray-500 mb-3">{t("Gmail から読み込んでいます…（数秒かかります）", "Loading from Gmail… (this takes a few seconds)")}</p>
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
