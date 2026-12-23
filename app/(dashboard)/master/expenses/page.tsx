import { getExpenses } from "@/lib/expenses";
import { getCurrentIsAdmin } from "@/lib/members";
import { ExpensesClient } from "./expenses-client";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  // 経費（家賃・広告費など）は管理者だけ（2026-12-23 尚樹「トレーナーに見えてもしゃあない」）
  const isAdmin = await getCurrentIsAdmin();
  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">管理者のみ閲覧できます</p>
      </div>
    );
  }
  const expenses = await getExpenses();
  return <ExpensesClient expenses={expenses} isAdmin={isAdmin} />;
}
