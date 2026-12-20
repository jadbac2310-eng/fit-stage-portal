import type { Metadata } from "next";
import { STORE_LINE_URL, FITSTAGE_TEL, FITSTAGE_TEL_INTL, WHATSAPP_URL } from "@/lib/trial-confirm-mail";
import { loadTrialConfirm, type ConfirmView } from "./load";
import { ConfirmRunner } from "./confirm-runner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ご予約の確認 / Booking confirmation｜FIT STAGE",
  robots: { index: false, follow: false },
};

/**
 * お客様用：体験の確定メールの「予約を確認しました」ボタンから開くページ（2026-11-14〜）。
 * ログイン不要（middleware の PUBLIC_PATHS）。リンクの署名で予約を特定する（lib/trial-confirm-token.ts）。
 * 開くと自動で「確認済み」を記録する（JavaScript で送る。リンクを先読みするだけのメールの安全チェックでは記録されない）。
 * ポータルの枠（目次など）は出さず、FIT STAGE のお知らせとして見せる。
 */
export default async function TrialConfirmPage({ searchParams }: { searchParams: Promise<{ t?: string; lang?: string }> }) {
  const { t, lang } = await searchParams;
  // 英語の確定メール・前日のメールのリンクは ?lang=en（2026-12-20〜）
  const en = lang === "en";
  const st = await loadTrialConfirm(t, en ? "en" : "ja");
  const tx = (ja: string, e: string) => (en ? e : ja);

  return (
    <div lang={en ? "en" : "ja"} className="min-h-screen bg-[#f4f5f7] text-gray-900">
      <header className="bg-navy-900 border-b-2 border-gold-500">
        <div className="max-w-md mx-auto px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-wordmark-white.png" alt="FIT STAGE" className="h-7 w-auto" />
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-6 space-y-4">
        {st.kind === "invalid" ? (
          <Box>
            <h1 className="text-lg font-bold mb-2">{tx("リンクを確認できませんでした", "We couldn't open this link")}</h1>
            <p className="text-sm text-gray-600 leading-relaxed">
              {tx("お手数ですが、メールのボタンをもう一度押していただくか、下記のLINE・お電話からご連絡ください。", "Please tap the button in the email again, or contact us on WhatsApp or by phone below.")}
            </p>
          </Box>
        ) : (
          <>
            {st.kind === "open" && t && <ConfirmRunner token={t} name={st.view.name} en={en} />}
            {st.kind === "done" && <Done name={st.view.name} en={en} />}
            {st.kind === "cancelled" && (
              <Box>
                <h1 className="text-lg font-bold mb-2">{tx("このご予約はキャンセルになっています", "This booking has been cancelled")}</h1>
                <p className="text-sm text-gray-600 leading-relaxed">{tx("あらためてご予約される場合は、下記のLINE・お電話からご連絡ください。", "To book again, please contact us on WhatsApp or by phone below.")}</p>
              </Box>
            )}
            {st.kind === "changed" && (
              <Box>
                <h1 className="text-lg font-bold mb-2">{tx("ご予約の日時が変更されています", "The date or time of your booking has changed")}</h1>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {tx("このメールのあとに日時が変わりました。いまのご予約は下のとおりです。新しいご案内メールのボタンから、あらためてご確認ください。", "The date or time changed after this email was sent. Your current booking is shown below. Please confirm it using the button in the newer email.")}
                </p>
              </Box>
            )}
            {st.kind === "past" && (
              <Box>
                <h1 className="text-lg font-bold mb-2">{tx("このご予約の日時は過ぎています", "The date of this booking has passed")}</h1>
                <p className="text-sm text-gray-600 leading-relaxed">{tx("ご不明な点がございましたら、下記のLINE・お電話からご連絡ください。", "If you have any questions, please contact us on WhatsApp or by phone below.")}</p>
              </Box>
            )}
            <Detail view={st.view} en={en} />
          </>
        )}

        <Box>
          <p className="text-sm font-bold mb-1">{tx("お時間の変更・お問い合わせ", "Changes and questions")}</p>
          <p className="text-sm text-gray-600 leading-relaxed mb-3">
            {tx("下記のLINEにてお願いいたします。お電話でも承ります。前日21時までのご連絡なら、変更・キャンセルは無料です。それ以降のキャンセル・無断キャンセルは1回分の消化となります。",
              "Please message us on WhatsApp, or call us. Free until 9 p.m. the day before. Later cancellations and missed appointments count as one session.")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {en
              ? <a href={WHATSAPP_URL} className="text-center rounded-md bg-[#25D366] text-white text-sm font-bold py-3">WhatsApp</a>
              : <a href={STORE_LINE_URL} className="text-center rounded-md bg-[#06C755] text-white text-sm font-bold py-3">LINEで連絡</a>}
            <a href={`tel:${en ? FITSTAGE_TEL_INTL.replace(/[\s-]/g, "") : FITSTAGE_TEL.replace(/-/g, "")}`} className="text-center rounded-md border border-gray-300 bg-white text-sm font-bold py-3">{tx("電話する", "Call us")}</a>
          </div>
          <p className="text-xs text-gray-500 text-center mt-2">TEL {en ? FITSTAGE_TEL_INTL : FITSTAGE_TEL}</p>
        </Box>
      </main>
    </div>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <section className="bg-white border border-gray-200 rounded-md px-4 py-4">{children}</section>;
}

function Done({ name, en }: { name: string; en?: boolean }) {
  return (
    <Box>
      <p className="text-gold-600 text-xs font-bold tracking-widest mb-1">CONFIRMED</p>
      <h1 className="text-lg font-bold mb-2">{en ? "Your booking is confirmed" : "ご予約を確認しました"}</h1>
      <p className="text-sm text-gray-600 leading-relaxed">{en ? `Thank you, ${name}. We look forward to seeing you.` : `${name} 様、ご確認ありがとうございます。当日お会いできることを楽しみにしております。`}</p>
    </Box>
  );
}

function Detail({ view, en }: { view: ConfirmView; en?: boolean }) {
  const row = "flex gap-3 py-2 border-b border-gray-100 last:border-b-0 text-sm";
  const th = `${en ? "w-20" : "w-16"} flex-shrink-0 text-gray-500`;
  return (
    <Box>
      <p className="text-sm font-bold mb-1">{en ? "Your booking" : "ご予約内容"}</p>
      <div>
        <div className={row}><span className={th}>{en ? "Name" : "お名前"}</span><span>{en ? view.name : `${view.name} 様`}</span></div>
        <div className={row}><span className={th}>{en ? "Date" : "日時"}</span><span>{view.slot}</span></div>
        {view.storeName && <div className={row}><span className={th}>{en ? "Place" : "店舗"}</span><span>{view.storeName}</span></div>}
        {view.address && (
          <div className={row}>
            <span className={th}>{en ? "Address" : "住所"}</span>
            <span>{view.address}{view.access && <span className="block text-xs text-gray-500 mt-0.5">{view.access}</span>}</span>
          </div>
        )}
        <div className={row}><span className={th}>{en ? "Session" : "内容"}</span><span>{en ? "Trial personal training (60 minutes)" : "体験パーソナルトレーニング（60分）"}<span className="block text-xs text-gray-500 mt-0.5">{en ? "The 60 minutes include a short consultation and the training itself." : "カウンセリング（目標や体の状態の確認）とトレーニングを含めた60分です。"}</span></span></div>
      </div>
    </Box>
  );
}

