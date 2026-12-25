import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { loadMonthReceivables } from "@/lib/receivables-load";
import { PaymentsClient } from "./payments-client";

export const dynamic = "force-dynamic";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  // 管理者のほか、領収書を作れる人（野口さん）も開ける。野口さんは見るのと領収書だけ（入金の記録は付けられない。2026-12-22）
  const me = await getCurrentMember();
  const isAdmin = !!me?.isAdmin;
  if (!canIssueReceipt(me)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }

  const { month: monthParam } = await searchParams;
  const month = monthParam || currentMonth();
  // その月だけ読む（締日ずれのための前月まで）。請求書の画面・まとめた領収書と同じ数え方
  const { receivables, billerMap } = await loadMonthReceivables(month);

  return (
    <PaymentsClient
      receivables={receivables}
      month={month}
      billerMap={billerMap}
      canEdit={isAdmin}
    />
  );
}
