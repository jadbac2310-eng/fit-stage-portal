"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ExternalLink, KeyRound, LogOut, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { visibleNavGroups, getActiveHref, navLabel, navGroupTitle, navDesc } from "./nav-config";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { LangSwitch } from "./lang-switch";
import { Avatar } from "@/components/ui/avatar";
import { ViewAsPicker, type ViewAsInfo } from "./view-as";

export function Sidebar({
  userName,
  avatarUrl,
  isAdmin = false,
  canContracts = false,
  canReceipt = false,
  viewAs,
  mobile = false,
  onClose,
}: {
  userName?: string;
  avatarUrl?: string;
  isAdmin?:  boolean;
  canContracts?:  boolean;
  canReceipt?: boolean;
  viewAs?:   ViewAsInfo;
  mobile?:   boolean;
  onClose?:  () => void;
}) {
  const pathname = usePathname();
  const activeHref = getActiveHref(pathname);
  const router   = useRouter();
  const lang = useLang();
  const t = useT();

  async function handleLogout() {
    if (!confirm(t("ログアウトしますか？", "Log out?"))) return;
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className={cn(
      // 濃紺の帯（会社のポータルらしい作り。2026-11-10）
      "flex-col bg-navy-900 text-white h-screen print:hidden",
      mobile ? "flex w-[82vw] max-w-xs" : "hidden lg:flex sticky top-0 w-60",
    )}>
      <div className="p-4 border-b-[3px] border-gold-500 flex-shrink-0">
        <div className="flex items-center gap-2.5">
          {/* 会社のロゴ（白い字＋金の線。尚樹が指定した画像を濃紺の上で見えるように白抜きにしたもの） */}
          <Link href="/dashboard" className="flex-1" aria-label="FIT STAGE ポータル">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-wordmark-white.png" alt="FIT STAGE" width={1087} height={383} className="h-10 w-auto" />
          </Link>
          {mobile && (
            <button onClick={onClose} aria-label={t("閉じる", "Close")} className="text-white/70 hover:text-white transition p-2 -mr-1">
              <X size={22} />
            </button>
          )}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto">
        {/* 目的ごとのまとまりに見出しを付ける（2026-11-12） */}
        {visibleNavGroups(isAdmin, canContracts, canReceipt).map((group) => {
          const list = (
              <ul>
                {group.items.map((node) => {
                  const Icon = node.icon;
                  const isActive = node.href === activeHref;
                  const className = cn(
                    "flex items-center transition-colors font-medium border-b border-white/10",
                    mobile ? "gap-3.5 py-3 px-4 text-[15px]" : "gap-2.5 py-2 px-4 text-sm",
                    isActive
                      ? "bg-navy-800 text-white font-bold shadow-[inset_4px_0_0_var(--portal-gold)]"
                      : "text-white/85 hover:bg-white/10 hover:text-white active:bg-white/10",
                  );
                  const inner = (
                    <>
                      {Icon && <Icon size={mobile ? 21 : 17} className="flex-shrink-0" />}
                      <span className="truncate">{navLabel(node, lang)}</span>
                      {node.external && <ExternalLink size={mobile ? 16 : 13} className="flex-shrink-0 ml-auto text-white/50" />}
                    </>
                  );
                  return (
                    <li key={node.href}>
                      {node.external ? (
                        <a href={node.href} target="_blank" rel="noopener noreferrer" className={className} title={navDesc(node, lang) || undefined}>
                          {inner}
                        </a>
                      ) : (
                        <Link href={node.href} className={className} title={navDesc(node, lang) || undefined}>
                          {inner}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
          );
          // 「その他」はたたんで出す。中の画面を開いているときは開いた状態にする（2026-12-23）
          if (group.collapsed) {
            const hasActive = group.items.some((n) => n.href === activeHref);
            return (
              <details key={group.title} open={hasActive} className="group">
                <summary className={cn(
                  "px-4 font-bold tracking-wider text-gold-500 bg-black/15 border-b border-white/10 cursor-pointer list-none flex items-center justify-between",
                  mobile ? "pt-3 pb-1.5 text-[11px]" : "pt-2.5 pb-1 text-[10px]",
                )}>
                  {navGroupTitle(group, lang)}
                  <ChevronDown size={mobile ? 16 : 13} className="transition-transform group-open:rotate-180" />
                </summary>
                {list}
              </details>
            );
          }
          return (
            <div key={group.title}>
              <p className={cn(
                "px-4 font-bold tracking-wider text-gold-500 bg-black/15 border-b border-white/10",
                mobile ? "pt-3 pb-1.5 text-[11px]" : "pt-2.5 pb-1 text-[10px]",
              )}>
                {navGroupTitle(group, lang)}
              </p>
              {list}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/15 flex-shrink-0 space-y-1">
        {userName && (
          <div className="flex items-center gap-2.5 px-3 py-2">
            <Avatar name={userName} src={avatarUrl} size="sm" />
            <span className="text-sm font-medium text-white truncate">{userName}</span>
          </div>
        )}
        {/* トレーナーの見え方を確かめる（代表だけ。2026-12-24） */}
        {viewAs && <ViewAsPicker info={viewAs} />}
        {/* 自分のパスワードを変える（2026-12-18〜） */}
        <Link href="/account" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white transition-colors w-full">
          <KeyRound size={18} />
          {t("パスワードを変える", "Change password")}
        </Link>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white transition-colors w-full"
        >
          <LogOut size={18} />
          {t("ログアウト", "Log out")}
        </button>
        {/* 言語の切り替え（日本語／英語） */}
        <div className="px-3 pt-1 pb-1">
          <LangSwitch dark />
        </div>
      </div>
    </aside>
  );
}
