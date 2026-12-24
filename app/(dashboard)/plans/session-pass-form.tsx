"use client";

// 回数券を追加するフォーム（プラン・回数券の画面と、レッスンの登録フォームの両方で使う）。
//
// 店舗／出張 → メニュー → 回数 をボタンで選ぶと、人数・回数・金額・メモが入る（金額はHPの料金表と同じ）。
// どれにも当てはまらない券（6回券など）は「その他（手で入れる）」で回数と金額を打つ。
//
// <form> にしていない（<div> とボタン）。レッスンの登録フォームの中から開くことがあり、
// フォームの中にフォームは置けないため。入力欄に name も付けていない（外側のフォームの送信に混ざらないように）。

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSessionPassAction } from "./actions";
import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/spinner";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { PASS_MENUS, PASS_MENU_GROUP_LABEL, passMenuName, type PassMenuGroup } from "@/lib/session-pass-menus";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, type Lang } from "@/lib/i18n";

/** メニューのボタンの英語（メモ欄に入る名前 passMenuName は日本語のまま） */
const PASS_MENU_GROUP_EN: Record<PassMenuGroup, string> = { store: "Studio", outcall: "On-site", outcall_en: "On-site (English)" };
function menuLabel(label: string, lang: Lang): string {
  if (lang !== "en") return label;
  const m = label.match(/^(\d+)名(\d+)分$/);
  if (!m) return label;
  return `${m[1]} ${m[1] === "1" ? "person" : "people"} · ${m[2]} min`;
}
const VALIDITY_EN: Record<string, string> = {
  "2回・4回券は1か月、8回券は2か月": "2 & 4 sessions: 1 month, 8 sessions: 2 months",
  "8回は3か月、16回は4か月、32回は6か月": "8 sessions: 3 months, 16: 4 months, 32: 6 months",
};

/** 今日の日付（端末の時刻で YYYY-MM-DD） */
function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function SessionPassForm({
  customerId, onClose, onCreated, isAdmin = false,
}: {
  customerId: string;
  onClose: () => void;
  /**
   * 管理者か。管理者は回数・金額を手で入れられ、「その他」も選べる。
   * 管理者でない人（野口さん。2026-12-23 尚樹「回数券トレーナーはたせない。あいみかおれ」）はメニューのボタンで選ぶだけで、
   * 金額は入れない（サーバーが PASS_MENUS の金額にする）。
   */
  isAdmin?: boolean;
  /** 追加できたときに、できた回数券の id を渡す（レッスンの登録フォームで、そのまま選ぶのに使う） */
  onCreated?: (passId: string) => void;
}) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const { locked: loading, run } = useSubmitLock();
  const [group, setGroup] = useState<PassMenuGroup | "custom">("store");
  const [menuIdx, setMenuIdx] = useState<number | null>(null);
  const [personCount, setPersonCount] = useState(1);
  const [totalCount, setTotalCount] = useState("");
  const [price, setPrice] = useState("");
  const [purchasedAt, setPurchasedAt] = useState(todayLocal);
  const [expiredAt, setExpiredAt] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const menus = PASS_MENUS.map((m, i) => ({ m, i })).filter(({ m }) => m.group === group);
  const menu = menuIdx != null ? PASS_MENUS[menuIdx] : null;

  function pickGroup(g: PassMenuGroup | "custom") {
    setGroup(g); setMenuIdx(null); setTotalCount(""); setPrice("");
    if (g === "custom") setNote("");
  }
  function pickMenu(i: number) {
    const m = PASS_MENUS[i];
    setMenuIdx(i); setPersonCount(m.personCount); setTotalCount(""); setPrice("");
    setNote(passMenuName(m));
  }
  function pickCount(count: number, amount: number) {
    setTotalCount(String(count)); setPrice(String(amount));
  }

  async function handleSubmit() {
    setError("");
    if (!isAdmin && (!menu || !menu.prices.some((p) => String(p.count) === totalCount))) {
      setError(tt("メニューと回数をボタンで選んでください", "Please choose the menu and the number of sessions")); return;
    }
    if (!(parseInt(totalCount, 10) > 0) || (isAdmin && price.trim() === "")) { setError(tt("回数と金額を入れてください", "Please enter the sessions and amount")); return; }
    if (!purchasedAt) { setError(tt("購入日を入れてください", "Please enter the purchase date")); return; }
    const fd = new FormData();
    fd.set("customerId", customerId);
    fd.set("personCount", String(personCount));
    fd.set("totalCount", totalCount);
    // 管理者でない人の金額は送らない（サーバーがメニューの金額にする）。どのメニューかを送る
    if (isAdmin) fd.set("price", price);
    if (menu) { fd.set("menuGroup", menu.group); fd.set("menuLabel", menu.label); }
    fd.set("purchasedAt", purchasedAt);
    fd.set("expiredAt", expiredAt);
    fd.set("note", note);
    await run(async () => {
      try {
        const result = await createSessionPassAction(fd);
        if (!result.ok) throw new Error(result.error);
        if (result.passId) onCreated?.(result.passId);
        onClose();
        router.refresh();
      } catch (e) { setError(e instanceof Error ? e.message : tt("保存できませんでした", "Couldn't save")); }
    });
  }

  const inputClass = "w-full min-w-0 max-w-full box-border px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500";
  const chip = (on: boolean) => cn(
    "py-2 rounded-lg border text-xs font-semibold",
    // 選んだボタンに hover の色を残さない（スマホはタップ後も hover が残るので、白文字が見えなくなる）
    on ? "bg-amber-500 border-amber-500 text-white" : "border-gray-300 text-gray-600 bg-white active:bg-gray-100",
  );

  return (
    <div className="bg-amber-50 rounded-xl p-3 border border-amber-200 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {(isAdmin ? (["store", "outcall", "outcall_en", "custom"] as const) : (["store", "outcall", "outcall_en"] as const)).map((g) => (
          <button key={g} type="button" onClick={() => pickGroup(g)} className={chip(group === g)}>
            {g === "custom" ? tt("その他", "Other") : lang === "en" ? PASS_MENU_GROUP_EN[g] : PASS_MENU_GROUP_LABEL[g]}
          </button>
        ))}
      </div>

      {group !== "custom" && (
        <>
          <div>
            <p className="text-xs font-medium text-gray-600 mb-1">{tt("メニュー", "Menu")}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {menus.map(({ m, i }) => (
                <button key={i} type="button" onClick={() => pickMenu(i)} className={chip(menuIdx === i)}>{menuLabel(m.label, lang)}</button>
              ))}
            </div>
          </div>
          {menu && (
            <div>
              <p className="text-xs font-medium text-gray-600 mb-1">{tt("回数をえらぶ", "Choose sessions")}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {menu.prices.map((p) => (
                  <button key={p.count} type="button" onClick={() => pickCount(p.count, p.amount)}
                    className={cn(chip(totalCount === String(p.count)), "flex flex-col items-center leading-tight py-1.5")}>
                    <span>{tt(`${p.count}回`, `${p.count}x`)}</span>
                    <span className={cn("text-[10px] font-normal tabular-nums", totalCount === String(p.count) ? "text-white/90" : "text-gray-400")}>
                      ¥{p.amount.toLocaleString("ja-JP")}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">{lang === "en" ? `Usual expiry from first use: ${VALIDITY_EN[menu.validity] ?? menu.validity}` : `有効期限の目安：初回利用日から ${menu.validity}`}</p>
            </div>
          )}
        </>
      )}

      {group === "custom" && (
        <div>
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("人数", "People")}</p>
          <div className="flex gap-2">
            {[1, 2].map((n) => (
              <button key={n} type="button" onClick={() => setPersonCount(n)} className={cn(chip(personCount === n), "flex-1")}>{tt(`${n}名様`, n === 1 ? "1 person" : `${n} people`)}</button>
            ))}
          </div>
        </div>
      )}

      {/* 管理者でない人：選んだ回数券を見せるだけ（回数・金額は手で入れない） */}
      {!isAdmin && (
        <p className="text-xs text-gray-700 bg-white border border-amber-200 rounded-lg px-2.5 py-2">
          {menu && totalCount
            ? lang === "en"
              ? `${totalCount} sessions · ¥${(menu.prices.find((p) => String(p.count) === totalCount)?.amount ?? 0).toLocaleString("ja-JP")} (standard price)`
              : `${totalCount}回券・¥${(menu.prices.find((p) => String(p.count) === totalCount)?.amount ?? 0).toLocaleString("ja-JP")}（料金表の金額）`
            : tt("上のボタンで、メニューと回数を選んでください。表に無い回数券は、管理者に頼んでください。", "Choose the menu and sessions above. For any other pass, ask an admin.")}
        </p>
      )}

      {/* 回数と金額。いつも出しておく（2026-11-19 尚樹「回数券の値段と回数も、入力できるように」。
          前は回数のボタンを押すまで隠れていて、手で入れられると分からなかった）。
          ボタンで選ぶと入り、そのあと手で直せる（特別価格・6回券など）。管理者だけ。 */}
      {isAdmin && <div>
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-gray-600 mb-1">{tt("回数", "Sessions")}</p>
            <input type="number" min="1" inputMode="numeric" placeholder={tt("例: 8", "e.g. 8")} value={totalCount} aria-label={tt("回数", "Sessions")}
              onChange={(e) => setTotalCount(e.target.value)} className={inputClass} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-gray-600 mb-1">{tt("金額（税込）", "Amount (incl. tax)")}</p>
            <input type="number" min="0" step="1" inputMode="numeric" placeholder={tt("例: 72000", "e.g. 72000")} value={price} aria-label={tt("金額（税込）", "Amount (incl. tax)")}
              onChange={(e) => setPrice(e.target.value)} className={inputClass} />
          </div>
        </div>
        {group !== "custom" && (
          <p className="text-[11px] text-gray-400 mt-1">{tt("上のボタンで選ぶと入ります。手で入れる・直すこともできます。", "Filled in when you tap a button above. You can also type or change it.")}</p>
        )}
      </div>}

      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("購入日", "Purchase date")}</p>
          <input type="date" value={purchasedAt} aria-label={tt("購入日", "Purchase date")} onChange={(e) => setPurchasedAt(e.target.value)} className={inputClass} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("有効期限（任意）", "Expiry date (optional)")}</p>
          <input type="date" value={expiredAt} aria-label={tt("有効期限", "Expiry date")} onChange={(e) => setExpiredAt(e.target.value)} className={inputClass} />
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-gray-600 mb-1">{tt("メモ", "Notes")}</p>
        <input value={note} aria-label={tt("メモ", "Notes")} onChange={(e) => setNote(e.target.value)} placeholder={tt("備考など", "Any notes")} className={inputClass} />
      </div>
      {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50">
          {tt("キャンセル", "Cancel")}
        </button>
        <button type="button" onClick={handleSubmit} disabled={loading}
          className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white text-xs font-semibold flex items-center justify-center gap-1">
          {loading && <Spinner size={12} />}{loading ? tt("追加中...", "Adding...") : tt("回数券を追加", "Add session pass")}
        </button>
      </div>
    </div>
  );
}
