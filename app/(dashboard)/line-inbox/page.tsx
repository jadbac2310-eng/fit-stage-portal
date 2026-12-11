import Link from "next/link";
import { getCurrentIsAdmin } from "@/lib/members";
import { getInboxMessages } from "@/lib/line-inbox";
import { LINE_INBOX_ACCOUNTS, isLineInboxAccount, lineMessageTypeLabel, type LineInboxMessage } from "@/lib/line-inbox-types";
import { PageTitle, tabsWrap, tabButton, tabCount } from "@/components/ui/page-title";

export const dynamic = "force-dynamic";

/**
 * 公式LINEの受信（2026-12-11 尚樹）。お客様用の公式LINE（店舗・出張）に届いたメッセージを新しい順に見るだけ。
 * 返信は今までどおり LINE のアプリで。管理者だけ（お客様の文がそのまま出るため）。
 */
export default async function LineInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const isAdmin = await getCurrentIsAdmin();
  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }

  const { account: accountParam } = await searchParams;
  const filter = accountParam && isLineInboxAccount(accountParam) ? accountParam : "all";
  const all = await getInboxMessages({ sinceDays: 60, limit: 500 });
  const rows = filter === "all" ? all : all.filter((m) => m.account === filter);
  const countOf = (a: "store" | "onsite") => all.filter((m) => m.account === a).length;

  const tabs: { key: string; label: string; count: number }[] = [
    { key: "all", label: "すべて", count: all.length },
    { key: "store", label: LINE_INBOX_ACCOUNTS.store.ja, count: countOf("store") },
    { key: "onsite", label: LINE_INBOX_ACCOUNTS.onsite.ja, count: countOf("onsite") },
  ];

  return (
    <div className="space-y-3">
      <PageTitle title="公式LINEの受信" sub="お客様用の公式LINE（店舗・出張）に届いたメッセージ。直近60日・新しい順。返信は LINE のアプリで" />

      <div className={tabsWrap}>
        {tabs.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/line-inbox" : `/line-inbox?account=${t.key}`} className={tabButton(filter === t.key)}>
            {t.label}
            <span className={tabCount(filter === t.key)}>{t.count}</span>
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 bg-white border border-[var(--portal-line)] px-4 py-6 text-center">
          まだ届いたメッセージはありません。LINE Developers で Webhook をつないだあとに届いたものから残ります。
        </p>
      ) : (
        <div className="bg-white border border-[var(--portal-line)] divide-y divide-[var(--portal-line)]">
          {rows.map((m) => <Row key={m.id} m={m} />)}
        </div>
      )}
    </div>
  );
}

function fmt(iso: string): string {
  return new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit",
  });
}

function Row({ m }: { m: LineInboxMessage }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <span className="font-bold text-gray-900 text-sm">{m.displayName ?? "（名前を取得できませんでした）"}</span>
        <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 font-semibold">{LINE_INBOX_ACCOUNTS[m.account].ja}</span>
        <span className="ml-auto tabular-nums">{fmt(m.sentAt)}</span>
      </div>
      <p className="mt-1 text-sm text-gray-800 whitespace-pre-wrap break-words">
        {m.type === "text" ? m.text : <span className="text-gray-500">{lineMessageTypeLabel(m.type, false)}</span>}
      </p>
    </div>
  );
}
