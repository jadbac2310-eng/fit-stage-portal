import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import { groupFindings, OPS_CHECK_LABEL, opsSlotLabel, type OpsFinding } from "@/lib/ops-check";
import { AI_DEPARTMENTS, BOARD_SEATS, BOARD_URL } from "./departments";

/**
 * AI部署の画面（2026-12-11 から案件ボードの入口）。
 * AI の仕事（頼む・返事待ち・進行中・完了・オフィスの絵）は案件ボードに一本化した。ここに残すのは
 * ボードへの入口・担当の顔ぶれ・ボードが読みにいく元の報告（業務チェック・HP の提案）だけ。
 */
export function AiOfficeView({ findings, growthSlot, openOrders = 0 }: {
  /** null＝読み込めなかった */
  findings: OpsFinding[] | null;
  /** HP・集客部の報告（サーチコンソールを読むので、ページとは別に後から出す） */
  growthSlot?: React.ReactNode;
  /** 前からある「社長からの指示」（会社のやることの【部署名】つき）で、まだ完了していない数 */
  openOrders?: number;
}) {
  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-5">
      <PageTitle title="AI部署" sub="AI の仕事は「案件ボード」にまとめました。ここには、ボードが読みにいく報告（業務チェック・HP の提案）を置いています。" />

      <section className="bg-navy-900 text-white border-b-4 border-gold-500 px-4 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold tracking-widest text-gold-500">案件ボード</p>
          <p className="text-sm mt-0.5">Claude に頼む・返事待ち・進行中・完了・オフィスの様子は、ボードで見ます。ポータルのやること・指示・業務チェックも、ボードに一緒に出ます。</p>
          {openOrders > 0 && <p className="text-xs text-white/80 mt-1">前に出した指示 {openOrders}件 も、ボードに並んでいます。</p>}
        </div>
        <a href={BOARD_URL} target="_blank" rel="noopener" className="flex-shrink-0 inline-flex items-center justify-center gap-1.5 bg-gold-500 text-navy-900 font-bold text-sm px-4 py-2">
          案件ボードを開く <ExternalLink size={15} />
        </a>
      </section>

      <SectionBox title="担当（ボードの席と同じ）" padded>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          {BOARD_SEATS.map((s) => (
            <li key={s.role} className="flex flex-wrap items-baseline gap-x-2 min-w-0">
              <span className="font-bold text-gray-900">{s.role}</span>
              {s.person && <span className="text-gray-700">{s.person}</span>}
              <span className="text-xs text-gray-500 w-full sm:w-auto">{s.does}</span>
            </li>
          ))}
        </ul>
      </SectionBox>

      {growthSlot}

      {/* 業務チェック部の報告 */}
      <SectionBox title={`点検担当 ${headOf("ops-check")}の報告（業務チェック・いまの状態）`} padded>
        {findings === null ? (
          <p className="text-sm text-red-600">データを読み込めませんでした。少し待ってから開き直してください。</p>
        ) : findings.length === 0 ? (
          <p className="text-sm text-gray-600">気になるところはありません。</p>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-gray-500">毎朝9時、まとめ役の朝の1通にも入ります。直したものは、この画面を開き直すと消えます。</p>
            {groupFindings(findings).map((g) => (
              <div key={g.kind}>
                <p className="text-sm font-bold text-gray-900">{OPS_CHECK_LABEL[g.kind].title}（{g.items.length}件）</p>
                <p className="text-xs text-gray-500 mb-1.5">{OPS_CHECK_LABEL[g.kind].why}</p>
                <ul className="border border-[var(--portal-line)] divide-y divide-[var(--portal-line)]">
                  {g.items.map((f) => <FindingRow key={`${f.kind}-${f.id}`} f={f} />)}
                </ul>
              </div>
            ))}
          </div>
        )}
      </SectionBox>
    </div>
  );
}

function FindingRow({ f }: { f: OpsFinding }) {
  return (
    <li>
      <Link href={`/schedule/${f.id}`} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-0.5 px-3 py-2 hover:bg-gray-50 text-sm">
        <span className="w-full sm:w-28 flex-shrink-0 text-xs sm:text-sm text-gray-500 tabular-nums">{opsSlotLabel(f.scheduledAt)}</span>
        <span className="flex-1 min-w-0 truncate font-medium text-gray-900">
          {f.customerName} 様{f.isTrial && <span className="ml-1 text-xs text-purple-600">体験</span>}
        </span>
        <span className={f.trainerName ? "text-gray-600 flex-shrink-0" : "text-amber-700 font-semibold flex-shrink-0"}>
          {f.trainerName || "担当なし"}
        </span>
      </Link>
    </li>
  );
}

/** 部署の部長の呼び名（「クリストファー・ノーラン部長」） */
export function headOf(key: string): string {
  const d = AI_DEPARTMENTS.find((x) => x.key === key);
  return d ? `${d.personName}${d.title}` : "";
}
