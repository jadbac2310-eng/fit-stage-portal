"use client";

import { usePathname } from "next/navigation";
import { Eye } from "lucide-react";

/**
 * 「トレーナーの見え方で見る」の切り替え（代表だけ。lib/view-as.ts）。
 * 切り替えはページを丸ごと読み込み直す（画面に残った前の人の中身を使わないため）。
 */
export type ViewAsInfo = { options: { id: string; name: string }[]; currentId?: string; currentName?: string };

function go(id: string, pathname: string) {
  const to = encodeURIComponent(pathname || "/dashboard");
  window.location.href = id ? `/api/view-as?id=${encodeURIComponent(id)}&to=${to}` : `/api/view-as?off=1&to=${to}`;
}

/** 左の目次のいちばん下に出す選択（代表だけ） */
export function ViewAsPicker({ info }: { info: ViewAsInfo }) {
  const pathname = usePathname();
  return (
    <label className="block px-3 py-1.5">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-gold-500 mb-1"><Eye size={13} /> 見え方を確かめる</span>
      <select
        value={info.currentId ?? ""}
        onChange={(e) => go(e.target.value, pathname)}
        className="w-full bg-navy-800 border border-white/20 text-white text-xs px-2 py-1.5"
      >
        <option value="">自分（代表）の画面</option>
        {info.options.map((o) => <option key={o.id} value={o.id}>{o.name} さんとして見る</option>)}
      </select>
    </label>
  );
}

/** 見え方を確かめているあいだ、画面のいちばん上に出す帯 */
export function ViewAsBar({ info }: { info: ViewAsInfo }) {
  const pathname = usePathname();
  return (
    <div className="sticky top-0 z-30 bg-gold-500 text-navy-900 px-3 py-2 print:hidden">
      <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <span className="flex items-center gap-1.5 font-bold"><Eye size={15} /> {info.currentName} さんの見え方を表示中（保存・変更はできません）</span>
        <span className="flex items-center gap-2 ml-auto">
          <select
            value={info.currentId ?? ""}
            onChange={(e) => go(e.target.value, pathname)}
            aria-label="ほかの人に切り替える"
            className="bg-white border border-navy-900/30 text-navy-900 text-xs px-2 py-1"
          >
            {info.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <button type="button" onClick={() => go("", pathname)} className="bg-navy-900 text-white font-bold px-3 py-1">元に戻す</button>
        </span>
      </div>
    </div>
  );
}
