import { getCurrentMember } from "@/lib/members";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { loadOptedOutCustomers, loadSurveys, surveyUrl, buildSurveyChatText } from "@/lib/surveys";
import { canSeeVoices } from "./access";
import { VoicesView, type VoiceItem } from "./voices-view";

export const dynamic = "force-dynamic";

/**
 * お客さまの声（アンケートの回答。2026-12-18〜。lib/surveys.ts）。
 * 上から：LINE で送る（メールが無いお客様）／点数のまとめ／回答の一覧／アンケートを止めているお客様。
 */
export default async function Page() {
  const [me, lang] = await Promise.all([getCurrentMember(), getLang()]);
  const t = makeT(lang);
  if (!canSeeVoices(me)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">{t("管理者と、お客さまの担当だけが見られます", "Only admins and the customer team can see this page")}</p>
      </div>
    );
  }
  const since = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString();
  const [{ rows, tableMissing }, optedOut] = await Promise.all([
    loadSurveys({ sinceIso: since }).catch(() => ({ rows: [], tableMissing: false })),
    loadOptedOutCustomers().catch(() => []),
  ]);
  const items: VoiceItem[] = rows.map((r) => {
    const url = surveyUrl(r.token);
    return { ...r, url, chatText: buildSurveyChatText(r, url) };
  });
  return <VoicesView items={items} optedOut={optedOut} tableMissing={tableMissing} now={Date.now()} />;
}
