import Link from "next/link";
import { ChevronLeft, Plus } from "lucide-react";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { PageTitle } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import { TrialEntryGuide, countPendingConsents } from "@/components/trial-entry/trial-entry-guide";
import { getConsentRecords } from "@/lib/consent-records";
import { FieldList, StepList, TRIAL_AFTER } from "../manual";

export const dynamic = "force-dynamic";

/**
 * 「体験の入力の仕方」（2027-01-02 尚樹「体験は体験で、体験の入力の仕方みたいな感じで」）。
 * 1 どこから入れるか（4つ）→ 2 欄の書き方 → 3 入れたあとにすること。文は ../manual.tsx と components/trial-entry/trial-entry-guide.tsx。
 */
export default async function TrialGuidePage() {
  const [lang, consents] = await Promise.all([getLang(), getConsentRecords()]);
  const t = makeT(lang);
  const en = lang === "en";

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10 space-y-4">
      <PageTitle
        title={t("体験の入力の仕方", "How to enter a trial")}
        sub={t("日程が決まったら、その日のうちにポータルへ。", "Enter it in the portal the same day the date is set.")}
      />

      <SectionBox title={t("1. どこから入れるか", "1. Where to enter it")}>
        <TrialEntryGuide lang={lang} pendingConsents={countPendingConsents(consents.records)} inBox />
      </SectionBox>

      <FieldList en={en} title={t("2. 「体験レッスンを追加」の欄の書き方", "2. Filling in \"Add trial lesson\"")} />
      <p className="text-xs text-gray-600 leading-relaxed -mt-1">
        {t("金額は入れなくて大丈夫です。実施形態と人数から、体験の料金が自動で入ります。", "You don't need to enter a price. It's set automatically from where it takes place and the number of people.")}
      </p>
      <Link href="/lessons/trial" className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-3 transition">
        <Plus size={16} />{t("体験レッスンの画面を開く", "Open Trial lessons")}
      </Link>

      <SectionBox title={t("3. 入れたあとにすること", "3. What to do next")}><StepList steps={TRIAL_AFTER} en={en} /></SectionBox>

      <Link href="/guide" className="inline-flex items-center gap-0.5 text-xs font-bold text-blue-700 hover:underline">
        <ChevronLeft size={13} />{t("ポータルの使い方へ戻る", "Back to How to use the portal")}
      </Link>
    </div>
  );
}
