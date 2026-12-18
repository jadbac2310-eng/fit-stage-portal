import type { Metadata } from "next";
import { getSurveyByToken } from "@/lib/surveys";
import { questionsFor, reviewUrl } from "@/lib/surveys-types";
import { SurveyForm } from "./survey-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "アンケート｜FIT STAGE",
  robots: { index: false, follow: false },
};

/**
 * お客様用：アンケートに答えるページ（2026-12-18〜。lib/surveys.ts）。
 * ログイン不要（middleware の PUBLIC_PATHS）。リンクの合言葉（customer_surveys.token）で1回分を特定する。
 * ポータルの枠（目次など）は出さず、FIT STAGE のお知らせとして見せる。日本語・英語を切り替えられる。
 */
export default async function SurveyPage({ searchParams }: { searchParams: Promise<{ t?: string; lang?: string }> }) {
  const { t, lang } = await searchParams;
  const s = await getSurveyByToken(t);
  const l = lang === "en" || lang === "ja" ? lang : s?.lang ?? "ja";

  return (
    <div className="min-h-screen bg-[#f4f5f7] text-gray-900">
      <header className="bg-navy-900 border-b-2 border-gold-500">
        <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-wordmark-white.png" alt="FIT STAGE" className="h-7 w-auto" />
          {s && (
            <a href={`/survey?t=${encodeURIComponent(t ?? "")}&lang=${l === "en" ? "ja" : "en"}`} className="text-xs text-white/80 underline">
              {l === "en" ? "日本語" : "English"}
            </a>
          )}
        </div>
      </header>
      <main className="max-w-md mx-auto px-4 py-6 space-y-4">
        {!s ? (
          <section className="bg-white border border-gray-200 rounded-md px-4 py-4">
            <h1 className="text-lg font-bold mb-2">{l === "en" ? "We could not open this survey" : "アンケートを開けませんでした"}</h1>
            <p className="text-sm text-gray-600 leading-relaxed">
              {l === "en"
                ? "Please open the link in the message again. If it still does not work, please contact us on LINE or WhatsApp."
                : "お手数ですが、メッセージのリンクをもう一度開いてください。開けない場合は、LINE でご連絡ください。"}
            </p>
          </section>
        ) : (
          <SurveyForm
            token={t ?? ""}
            lang={l}
            kind={s.kind}
            name={s.customerName}
            trainerName={s.trainerName}
            period={s.period}
            answered={!!s.answeredAt}
            reviewUrl={reviewUrl(s.storeKey)}
            questions={questionsFor(s.kind)}
          />
        )}
      </main>
    </div>
  );
}
