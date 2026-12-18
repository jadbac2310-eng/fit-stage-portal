"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startEnrollAction, verifyCodeAction } from "./actions";

/** 認証アプリの6桁を入れる画面（はじめての人には QR を出す） */
export function MfaForm({ name, factorId }: { name: string; factorId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [enroll, setEnroll] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const fid = factorId ?? enroll?.factorId ?? null;

  const submit = () => {
    if (!fid) return;
    setErr("");
    start(async () => {
      const r = await verifyCodeAction(fid, code);
      if (r.ok) { router.push("/dashboard"); router.refresh(); return; }
      setErr(r.error);
    });
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  if (!factorId && !enroll) {
    return (
      <div className="space-y-3 text-sm text-gray-700 leading-relaxed">
        <p>{name} さん、管理者のアカウントは2段階認証が必要です（はじめの1回だけ設定します）。</p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>スマホに認証アプリ（Google Authenticator や Microsoft Authenticator）を入れる</li>
          <li>下のボタンを押して、出てきた QR をアプリで読み取る</li>
          <li>アプリに出た6桁の数字を入れる</li>
        </ol>
        {err && <p className="text-red-600 font-bold">{err}</p>}
        <button disabled={pending} className="w-full rounded-xl bg-navy-900 text-white font-bold py-3 disabled:opacity-60"
          onClick={() => start(async () => {
            setErr("");
            const r = await startEnrollAction();
            if (r.ok) setEnroll({ factorId: r.factorId, qr: r.qr, secret: r.secret }); else setErr(r.error);
          })}>
          {pending ? "準備しています…" : "設定を始める"}
        </button>
        <button onClick={logout} className="w-full text-xs text-gray-500 underline">ログアウト</button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm text-gray-700">
      {enroll ? (
        <>
          <p>認証アプリで、この QR を読み取ってください。</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enroll.qr} alt="2段階認証の QR コード" className="w-48 h-48 mx-auto border border-gray-200 rounded" />
          <p className="text-xs text-gray-500 break-all">読み取れないときは、アプリに次の文字を入れてください：<br /><span className="font-mono">{enroll.secret}</span></p>
          <p>アプリに出た6桁の数字を入れてください。</p>
        </>
      ) : (
        <p>{name} さん、認証アプリに出ている6桁の数字を入れてください。</p>
      )}
      <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        className="w-full text-center text-2xl tracking-[0.4em] font-mono rounded-xl border border-gray-300 py-3" placeholder="000000" />
      {err && <p className="text-red-600 font-bold">{err}</p>}
      <button disabled={pending || code.length !== 6} onClick={submit}
        className="w-full rounded-xl bg-navy-900 text-white font-bold py-3 disabled:opacity-60">
        {pending ? "確かめています…" : "確かめる"}
      </button>
      {!enroll && <p className="text-xs text-gray-500">認証アプリを失くしたときは、ほかの管理者に「2段階認証をやり直す」を頼んでください。</p>}
      <button onClick={logout} className="w-full text-xs text-gray-500 underline">ログアウト</button>
    </div>
  );
}
