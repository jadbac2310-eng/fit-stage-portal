import { Skeleton } from "@/components/ui/skeleton";

/**
 * 読み込み中の骨組み（2026-12-01 尚樹「ポータルの動きのスピード感を」）。
 * 自分の loading.tsx を持たないページ（請求書・やること・単発の仕事・AI部署・SEO・今日の一手 など）でも、
 * 目次を押した瞬間に画面が切り替わるようにする。前は読み込みが終わるまで前の画面のまま止まって見えた。
 */
export default function DashboardGroupLoading() {
  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <div className="mb-4 flex items-center gap-2">
        <span aria-hidden className="w-1.5 h-6 bg-[var(--portal-navy)]" />
        <Skeleton className="h-6 w-40" />
      </div>
      <div className="bg-white border border-[var(--portal-line)]">
        <div className="px-3 py-2.5 border-b-2 border-[var(--portal-navy)]"><Skeleton className="h-4 w-28" /></div>
        <div className="p-3 space-y-2.5">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-4 w-full" />)}
        </div>
      </div>
    </div>
  );
}
