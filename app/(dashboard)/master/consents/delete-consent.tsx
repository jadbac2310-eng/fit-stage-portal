"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { deleteConsentRecordAction } from "./actions";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";

/**
 * 同意の記録を1件消す小さなボタン（2026-12-01 尚樹「消すボタンたす」）。
 * 試しで送った記録を一覧から外すためのもの。消えるのは記録だけで、顧客・体験レッスンは消えない。
 */
export function DeleteConsent({ record }: { record: ConsentRecord }) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="mt-3 flex items-center justify-end gap-2 flex-wrap">
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const linked = record.customerId
            ? tt("\n顧客・体験レッスンは消えません（消すときは、それぞれの画面で消してください）。", "\nThe client and trial are not deleted (delete them on their own screens if needed).")
            : "";
          if (!confirm(lang === "en" ? `Delete the consent record for "${record.fullName}"?\nThis can't be undone.${linked}` : `「${record.fullName}」様の同意の記録を消しますか？\n消すと元に戻せません。${linked}`)) return;
          setError("");
          start(async () => {
            const r = await deleteConsentRecordAction(record.id);
            if (!r.ok) { setError(r.error); return; }
            router.refresh();
          });
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-red-600 border border-red-200 bg-red-50/60 hover:bg-red-50 transition disabled:opacity-50"
      >
        <Trash2 size={12} /> {pending ? tt("消しています…", "Deleting…") : tt("この記録を消す", "Delete this record")}
      </button>
    </div>
  );
}
