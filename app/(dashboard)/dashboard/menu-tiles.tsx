import Link from "next/link";
import { visibleNavGroups, navLabel, navGroupTitle, navDesc } from "@/components/layout/nav-config";
import { makeT, type Lang } from "@/lib/i18n";
import { SectionBox } from "@/components/ui/section-box";
import { cn } from "@/lib/cn";

/**
 * 「メニュー」。目次と同じ行き先を、四角いタイルで並べる（会社のポータルらしい作り。2026-11-10）。
 * 行き先は目次（NAV_TREE）から作るので、目次に足せばここにも出る。
 * いちばんよく使うスケジュールだけ金色にしてある。
 */
export function MenuTiles({ isAdmin, canContracts = false, canReceipt = false, lang = "ja" }: { isAdmin: boolean; canContracts?: boolean; canReceipt?: boolean; lang?: Lang }) {
  const t = makeT(lang);
  // 目次と同じまとまり（2026-11-12）。ダッシュボード自身は出さない
  const groups = visibleNavGroups(isAdmin, canContracts, canReceipt)
    .map((g) => ({ ...g, items: g.items.filter((n) => n.href !== "/dashboard") }))
    .filter((g) => g.items.length > 0);
  return (
    <SectionBox title={t("メニュー", "Menu")} action={{ label: t("どこに何があるか", "Where is what"), href: "/guide" }}>
      <div className="p-2.5 space-y-2.5">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="text-[11px] font-bold text-gray-500 mb-1 flex items-center gap-1.5">
              <span aria-hidden className="w-1.5 h-1.5 bg-[var(--portal-gold)]" />{navGroupTitle(g, lang)}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {g.items.map((n) => {
                const Icon = n.icon;
                const cls = cn(
                  "aspect-square flex flex-col items-center justify-center gap-1.5 px-1 text-center text-[11px] font-bold leading-tight transition active:opacity-80",
                  n.href === "/schedule" ? "bg-gold-500 text-white hover:bg-gold-600"
                    : n.external ? "bg-white text-blue-700 border border-blue-700 hover:bg-blue-50"
                    : "bg-navy-900 text-white hover:bg-navy-800",
                );
                const inner = (<>{Icon && <Icon size={22} strokeWidth={1.7} />}<span>{navLabel(n, lang)}</span></>);
                return n.external
                  ? <a key={n.href} href={n.href} target="_blank" rel="noopener noreferrer" className={cls} title={navDesc(n, lang) || undefined}>{inner}</a>
                  : <Link key={n.href} href={n.href} className={cls} title={navDesc(n, lang) || undefined}>{inner}</Link>;
              })}
            </div>
          </div>
        ))}
      </div>
    </SectionBox>
  );
}

/** 「目的別で探す」。よくやる作業へ1回で行くリンク */
export function QuickLinks({ isAdmin, lang = "ja" }: { isAdmin: boolean; lang?: Lang }) {
  const t = makeT(lang);
  // 管理者向けに並べていた行き先（入金・請求書・顧客・入会申し込み・回数券・単発の仕事）は、
  // 2026-11-12 にメニューのまとまりへ全部入れたので、ここでは出さない（同じものが2か所に並ばないように）
  if (isAdmin) return null;
  const links: { label: string; href: string }[] = [
    { label: t("レッスンを追加", "Add a session"), href: "/lessons/regular" },
    { label: t("体験を追加", "Add a trial"), href: "/lessons/trial" },
    { label: t("自分の歩合を見る", "See my commission"), href: "/commissions" },
    { label: t("お客様の記入を見る", "See customer forms"), href: "/intake" },
    { label: t("回数券の残りを見る", "See session passes"), href: "/plans" },
  ];
  return (
    <SectionBox title={t("目的別で探す", "Quick links")}>
      <div className="grid grid-cols-2 gap-1.5 p-2.5">
        {links.map((l) => (
          <Link key={l.href} href={l.href}
            className="flex items-center justify-between gap-2 bg-blue-50 border border-[var(--portal-line)] px-2.5 py-2.5 text-xs font-bold text-gray-900 hover:bg-blue-100 transition">
            <span className="min-w-0 truncate">{l.label}</span>
            <span aria-hidden className="w-4 h-4 flex-shrink-0 rounded-full border border-blue-700 text-blue-700 flex items-center justify-center text-[11px] leading-none">›</span>
          </Link>
        ))}
      </div>
    </SectionBox>
  );
}
