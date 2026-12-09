import Link from "next/link";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getConsentRecords } from "@/lib/consent-records";
import { getMembershipApplications } from "@/lib/membership-applications";
import { buildIntakeEntries } from "@/lib/intake";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { PageTitle } from "@/components/ui/page-title";
import { IntakeList } from "@/components/intake/intake-list";

export const dynamic = "force-dynamic";

/** 何日前までの体験予約を出すか（同意・入会申込は件数が少ないので全部） */
const TRIAL_DAYS = 180;

/** n日前の日付（YYYY-MM-DD） */
function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

/**
 * お客様の記入（2026-12-09 尚樹「入会申し込みとか、同意とか、お客様記入したところわかりやすくまとめたい」）。
 * HPの体験予約フォーム・確認事項の同意・入会フォームから届いたものを、届いた新しい順に1本で出す。
 * 中身の組み立ては lib/intake.ts（顧客のページと同じ）。体験レッスンの登録・対応済みにする・消すは、今までの画面で行う。
 */
export default async function IntakePage() {
  const since = daysAgo(TRIAL_DAYS);
  const [trials, consents, applications, lang] = await Promise.all([
    getTrialLessons(since),
    getConsentRecords(),
    getMembershipApplications().catch(() => []),
    getLang(),
  ]);
  const t = makeT(lang);
  const entries = buildIntakeEntries({ trials, consents: consents.records, applications }, lang);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10">
      <PageTitle
        title={t("お客様の記入", "Customer forms")}
        sub={t("HPの体験予約・確認事項の同意・入会フォームから届いたもの（新しい順）", "Trial bookings, consents and membership forms from the website (newest first)")}
      />
      <div className="flex flex-wrap gap-2 mb-3 text-xs">
        <Link href="/master/consents" className="px-2.5 py-1.5 border border-[var(--portal-line)] bg-white rounded-lg text-gray-700 hover:bg-gray-50">
          {t("同意の記録（体験レッスンを登録・記録を消す）", "Consent records (register trial / delete)")} →
        </Link>
        <Link href="/master/applications" className="px-2.5 py-1.5 border border-[var(--portal-line)] bg-white rounded-lg text-gray-700 hover:bg-gray-50">
          {t("入会申し込み（対応済みにする・QR）", "Applications (mark done / QR codes)")} →
        </Link>
      </div>
      <p className="text-[11px] text-gray-500 mb-3 leading-relaxed">
        {t(
          `体験予約フォーム・入会フォームと一緒に届いた「確認事項への同意」は、その行の中に「確認事項：同意済み」と出します。「同意」の行は、同意ボタンで届いたものです。体験予約は${TRIAL_DAYS}日前までの分。`,
          `Consents sent together with a trial booking or membership form are shown inside that row. "Consent" rows are those sent with the consent button. Trial bookings from the last ${TRIAL_DAYS} days.`,
        )}
      </p>
      {!consents.ready && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
          {t("同意の記録の表がまだ無いので、同意は出ていません。", "The consent table is not ready, so consents are not shown.")}
        </p>
      )}
      <IntakeList entries={entries} />
    </div>
  );
}
