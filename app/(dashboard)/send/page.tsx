import { CustomerSendPanel, type SendChoice } from "@/components/customer-send/customer-send-panel";
import { PageTitle } from "@/components/ui/page-title";
import { getT } from "@/lib/i18n-server";

/**
 * 「お客様に送る」だけの画面（2026-12-05 尚樹「お客様に送るやつの一覧もメニューに入れた方がわかりやすくない？」）。
 * 左のメニュー「お客さま・営業」のいちばん上。中身は体験レッスン・同意の記録・入会申し込みの上にあるものと同じ部品。
 * ?type=agree|reserve|join|line で最初から選んだ状態にできる（ポータルの地図 /guide から使う）。
 */
export default async function SendPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  const t = await getT();
  const initial: SendChoice | undefined =
    type === "agree" || type === "reserve" || type === "join" || type === "line" ? type : undefined;

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10">
      <PageTitle
        title={t("お客様に送る", "Send to customer")}
        sub={t(
          "お客様の状況を選ぶと、送るリンクと文面が出ます。① 日程が決まっている人 ② まだ何も決まっていない人 ③ 体験のあと入会する人 ④ 店舗のLINEを追加してもらう",
          "Pick the customer's situation to get the link and message. ① Date decided ② Nothing decided yet ③ Joining after the trial ④ Add the studio LINE",
        )}
      />
      <CustomerSendPanel bare initial={initial} />
    </div>
  );
}
