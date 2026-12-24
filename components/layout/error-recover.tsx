"use client";

import { useEffect, useState } from "react";

/**
 * 画面が読み込めなかったとき（Next.js の「This page couldn't load」の代わり。2026-12-24 尚樹「スケジュールをいじったあと LINE を開いて戻ったらこの画面になる」）。
 * よくある原因は、ログインが切れたまま画面の続きを読もうとしたこと（12/24 22:01 に「Refresh Token Not Found」が出ていた）や、電波の切り替わり。
 * どちらも、ページを丸ごと読み込み直せば直る（ログインが切れていればログインの画面に行く）。
 * そこで、まず1回だけ自動で読み込み直す。20秒以内にまた出たら（読み込み直しても直らないとき）は、ボタンだけ出して止める（くり返さないため）。
 */
const KEY = "portal_error_reload_at";

export function ErrorRecover() {
  const [manual, setManual] = useState(false);
  useEffect(() => {
    let last = 0;
    try { last = Number(sessionStorage.getItem(KEY) ?? "0"); } catch { /* 使えない端末 */ }
    if (Date.now() - last > 20_000) {
      try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* 使えない端末 */ }
      window.location.reload();
    } else {
      // sessionStorage はブラウザでしか読めないので、描いたあとに切り替える
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setManual(true);
    }
  }, []);

  return (
    <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 360, textAlign: "center", color: "#1f2937" }}>
        <p style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
          {manual ? "画面を読み込めませんでした / Couldn't load this page" : "読み込み直しています… / Reloading…"}
        </p>
        {manual && (
          <>
            <p style={{ fontSize: 13, lineHeight: 1.7, marginBottom: 16, color: "#4b5563" }}>
              電波が弱いか、ログインが切れているかもしれません。下のボタンで読み込み直してください（ログインの画面が出たら、ログインし直してください）。
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button type="button" onClick={() => window.location.reload()} style={{ background: "#1e2a4a", color: "#fff", padding: "10px 16px", fontSize: 14, fontWeight: 700, border: 0 }}>
                読み込み直す / Reload
              </button>
              <button type="button" onClick={() => { window.location.href = "/login"; }} style={{ background: "#fff", color: "#1e2a4a", padding: "10px 16px", fontSize: 14, border: "1px solid #cbd5e1" }}>
                ログインし直す
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
