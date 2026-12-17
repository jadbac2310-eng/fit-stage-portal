import { renderPipeline } from "../pipeline/render";

export const dynamic = "force-dynamic";
// Gmail につなぐので Node で動かす（Gmail の待ちは20秒で打ち切る）
export const runtime = "nodejs";
export const maxDuration = 30;

/** 新規のお客さま（LINE・メール）（2026-12-17。見た目と動きは ../pipeline/pipeline-view.tsx） */
export default async function Page({ searchParams }: { searchParams: Promise<{ hidden?: string }> }) {
  return renderPipeline("lead", searchParams);
}
