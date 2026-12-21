import { getCurrentIsAdmin, getCurrentMember } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { loadMailInbox, threadsFor } from "@/lib/mail-inbox";
import { MailInboxView } from "./mail-inbox-view";

export const dynamic = "force-dynamic";
// Gmail につなぐので Node で動かす（Edge では動かない）。Gmail の待ちは20秒で打ち切る
export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * メールの受信箱（2026-12-13 尚樹「サムにも info@ のメールを見せたい。Gmail のパスワードは渡したくない」）。
 * FIT STAGE の Gmail に届いたメールを、開いたときにその場で読む（保存しない・見るだけ。返信・送信・削除・既読はしない）。
 *
 * だれに何を見せるか（lib/mail-inbox-classify.ts）：
 *   管理者 … 全部のスレッド
 *   スタッフ … 英語の人のメールと、トレーナーの応募だけ
 * **絞り込みはここ（サーバー）でかける。** 見せないメールは、ブラウザに1文字も送らない。
 */
export default async function MailInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ r?: string }>;
}) {
  const [me, isAdmin, lang] = await Promise.all([getCurrentMember(), getCurrentIsAdmin(), getLang()]);
  const t = makeT(lang);
  if (!me) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">{t("ログインしている担当者だけが見られます", "Only signed-in staff can see this page")}</p>
      </div>
    );
  }

  // 「更新」を押した時刻（?r=）。これより古い結果は取り直す（おかしな値は loadMailInbox が無視する）
  const { r } = await searchParams;
  const load = await loadMailInbox({ refreshAfter: Number(r) });
  if (!load.ok) {
    // スタッフには理由を出さない（「いま読めません」だけ）
    return <MailInboxView isAdmin={isAdmin} threads={[]} fetchedAt={null} failure={isAdmin ? load.reason : "hidden"} />;
  }
  return (
    <MailInboxView
      isAdmin={isAdmin}
      reception={!isAdmin && canReception(me)}
      threads={threadsFor(load.threads, isAdmin ? true : canReception(me) ? "reception" : false)}
      fetchedAt={new Date(load.fetchedAt).toISOString()}
      capped={load.capped}
      inboxOnly={load.mailbox === "inbox"}
      account={isAdmin ? load.account : undefined}
    />
  );
}
