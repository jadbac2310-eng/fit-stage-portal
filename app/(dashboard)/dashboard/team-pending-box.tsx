import Link from "next/link";
import { SectionBox } from "@/components/ui/section-box";
import { opsSlotLabel, type OpsFinding } from "@/lib/ops-check";

/**
 * 代表だけに出す「みんなの完了忘れ」（2026-12-01 尚樹）。
 *
 * 昨日より前なのに「予定」のままのレッスン・体験を、担当者を問わず並べる。
 * 拾い方は業務チェック部と同じ runOpsChecks（過去60日まで）。朝のLINEで本人にも知らせているが、
 * 代表がダッシュボードを開いたときにも、誰の分が残っているか分かるようにした。
 * 自分が担当の分は、上の「完了にしていないレッスン」に出るのでここには入れない。
 * 通常レッスンの「完了」は担当者本人しか押せないので、ここは見るだけ（押すと詳細へ）。
 * 何も無い日は箱ごと出さない。
 */
const SHOW = 8;

export function TeamPendingBox({ findings }: { findings: OpsFinding[] }) {
  if (findings.length === 0) return null;
  const shown = findings.slice(-SHOW).reverse(); // 新しい順
  const rest = findings.length - shown.length;
  const byTrainer = new Map<string, number>();
  for (const f of findings) {
    const name = f.trainerName || "担当なし";
    byTrainer.set(name, (byTrainer.get(name) ?? 0) + 1);
  }
  const summary = [...byTrainer.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join("・");

  return (
    <SectionBox title={`みんなの完了忘れ（${findings.length}件）`} action={{ label: "全部見る", href: "/ai-office" }}>
      <p className="px-3 py-2 text-xs bg-gold-50 text-gray-800 border-b border-[var(--portal-line)]">
        <span className="font-bold">終わったのに「予定」のまま</span>
        <span className="text-gray-500">　{summary}</span>
      </p>
      <ul className="divide-y divide-[var(--portal-line)]">
        {shown.map((f) => (
          <li key={f.id}>
            <Link href={`/schedule/${f.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 text-sm">
              <span className="w-24 flex-shrink-0 text-xs text-gray-500 tabular-nums">{opsSlotLabel(f.scheduledAt)}</span>
              <span className="flex-1 min-w-0 truncate font-medium text-gray-900">
                {f.customerName} 様{f.isTrial && <span className="ml-1 text-xs text-purple-600">体験</span>}
              </span>
              <span className={f.trainerName ? "text-xs text-gray-600 flex-shrink-0" : "text-xs text-amber-700 font-semibold flex-shrink-0"}>
                {f.trainerName || "担当なし"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-3 py-2 text-[11px] text-gray-500 border-t border-[var(--portal-line)]">
        {rest > 0 ? `ほか ${rest}件（古い分）。` : ""}完了を押せるのは担当者本人です（毎朝9時に本人へLINEでも知らせています）。
      </p>
    </SectionBox>
  );
}
