import { getCurrentIsAdmin } from "@/lib/members";
import { loadOpsFindings } from "@/lib/ops-check-load";
import { getTasks } from "@/lib/tasks";
import { ordersOf } from "@/lib/ai-orders";
import { Suspense } from "react";
import { AiOfficeView } from "./ai-office-view";
import { GrowthSection } from "./growth-section";

export const dynamic = "force-dynamic";

/**
 * AI部署（2026-11-16 尚樹の依頼「FIT STAGE を AI の担当者による擬似会社にしたい。社長の下に部署があって、可視化したい」）。
 * 2026-12-11 から案件ボードの入口（AI の仕事はボードに一本化。departments.ts の BOARD_URL）。
 *
 * 社長（代表）の下に、AIの部署を並べて見せる。部署ごとに、何をしているか・いつ動くか・今日の報告。
 * いま実際に動いているのは「業務チェック部」（毎朝の LINE と、この画面の報告）と「ポータル開発部」（Claude Code のセッション）。
 * 部署の一覧は departments.ts。部署を増やすときはそこに足す。
 */
export default async function AiOfficePage() {
  const isAdmin = await getCurrentIsAdmin();
  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }

  const [findings, tasks] = await Promise.all([
    loadOpsFindings().catch(() => null),
    getTasks().catch(() => []),   // 前に出した指示（【部署名】つき）。ボードにも出る
  ]);
  const openOrders = ordersOf(tasks).filter((o) => o.task.status !== "完了").length;
  return (
    <AiOfficeView
      findings={findings}
      openOrders={openOrders}
      growthSlot={
        <Suspense fallback={<p className="text-xs text-gray-400 border border-[var(--portal-line)] bg-white px-3 py-3">HP担当の報告を読み込んでいます…</p>}>
          <GrowthSection />
        </Suspense>
      }
    />
  );
}
