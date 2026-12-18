import { getCurrentIsAdmin, getCurrentMember } from "@/lib/members";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { loadPipeline, syncPipeline } from "@/lib/pipeline";
import type { PipelineSyncReport } from "@/lib/pipeline-types";
import { PipelineView } from "./pipeline-view";
import { canEditPipeline } from "@/lib/pipeline-access";
import type { PipelineKind } from "@/lib/pipeline-types";

/**
 * 応募者・新規のお客さま（2026-12-17 尚樹「トレーナー応募は全部ポータルにリストアップ。連絡がついているか、日程が決まっているかを
 * 全部確認できるように。LINE と Gmail でやり取りしている新規のお客さんもリストアップ。全部随時更新で」）。
 * 2026-12-17 の夜、尚樹「お客さんとトレーナーの応募を同じところに入れないで」で、画面を2つに分けた：
 * トレーナー応募 /recruits ・ 新規のお客さま /leads（どちらもこの関数で描く。/pipeline は古いリンク用の転送）。
 * 開いたときに取り込み（60秒に1回まで）、表から読んで出す。管理者とスタッフが見られる（ログインが要る）。
 * 外した行（hidden）は、管理者が「外した行も見る」を押したときだけ渡す。
 */
export async function renderPipeline(
  kind: PipelineKind,
  searchParams: Promise<{ hidden?: string }>,
) {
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

  const { hidden } = await searchParams;
  const showHidden = isAdmin && hidden === "1";

  let report: PipelineSyncReport = { tableMissing: false };
  try {
    report = await syncPipeline();
  } catch {
    report = { tableMissing: false, failed: true };
  }
  let entries: Awaited<ReturnType<typeof loadPipeline>>["entries"] = [];
  let tableMissing = report.tableMissing;
  try {
    const loaded = await loadPipeline({ includeHidden: showHidden });
    entries = loaded.entries;
    tableMissing = tableMissing || loaded.tableMissing;
  } catch {
    report = { ...report, failed: true };
  }

  const renderedAt = new Date().getTime();

  return (
    <PipelineView
      isAdmin={isAdmin}
      canEdit={canEditPipeline(me)}
      entries={entries}
      kind={kind}
      showHidden={showHidden}
      tableMissing={tableMissing}
      // Gmail が読めなかった理由は管理者にだけ（スタッフには「メールの分は少し古いかも」だけ）
      mailProblem={report.mailProblem ? (isAdmin ? report.mailProblem : "hidden") : undefined}
      failed={!!report.failed}
      now={renderedAt}
    />
  );
}
