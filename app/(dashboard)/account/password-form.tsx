"use client";

import { useState, useTransition } from "react";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { passwordProblem } from "@/lib/password-rules";
import { toEnglishError } from "@/lib/action-errors-en";
import { changeMyPasswordAction } from "./actions";

export function PasswordForm({ name, email, isAdmin }: { name: string; email: string; isAdmin: boolean }) {
  const t = useT();
  const lang = useLang();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const hint = next ? passwordProblem(next, email) : null;
  const input = "w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm";

  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-xl font-bold">{t("パスワードを変える", "Change password")}</h1>
      <p className="text-sm text-gray-600 leading-relaxed">
        {t(`${name} さんのパスワードです。ほかのサイトと同じパスワードは使わないでください。`,
          `This is the password for ${name}. Don't reuse a password from another site.`)}
      </p>
      <form className="space-y-3 bg-white border border-gray-200 rounded-xl p-4"
        onSubmit={(e) => {
          e.preventDefault(); setMsg(null);
          start(async () => {
            const r = await changeMyPasswordAction(cur, next, conf);
            if (r.ok) { setMsg({ ok: true, text: t("変えました。次のログインから新しいパスワードを使ってください。", "Done. Use the new password next time you log in.") }); setCur(""); setNext(""); setConf(""); }
            else setMsg({ ok: false, text: r.error });
          });
        }}>
        <label className="block text-xs font-semibold text-gray-600">{t("今のパスワード", "Current password")}
          <input type={show ? "text" : "password"} autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={input} required />
        </label>
        <label className="block text-xs font-semibold text-gray-600">{t("新しいパスワード", "New password")}
          <input type={show ? "text" : "password"} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} required />
        </label>
        <p className={`text-xs ${hint ? "text-amber-700" : "text-gray-500"}`}>
          {hint ? (lang === "en" ? toEnglishError(hint) : hint) : t("8文字以上。英字と数字をまぜてください。", "At least 8 characters. Mix letters and numbers.")}
        </p>
        <label className="block text-xs font-semibold text-gray-600">{t("新しいパスワード（もう一度）", "New password (again)")}
          <input type={show ? "text" : "password"} autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} className={input} required />
        </label>
        <label className="flex items-center gap-2 text-xs text-gray-600">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("文字を表示する", "Show characters")}
        </label>
        {msg && <p className={`text-sm font-bold ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
        <button disabled={pending || !!hint || !cur || next !== conf} className="w-full rounded-xl bg-navy-900 text-white font-bold py-3 disabled:opacity-50">
          {pending ? t("変えています…", "Saving…") : t("パスワードを変える", "Change password")}
        </button>
      </form>
      {isAdmin && (
        <p className="text-xs text-gray-500 leading-relaxed">
          {t("管理者は、ログインのたびに認証アプリの6桁の数字も入れます（2段階認証）。認証アプリを失くしたときは、ほかの管理者に「トレーナー・スタッフ」の画面から「2段階認証をやり直す」を頼んでください。",
            "Admins also enter a 6-digit code from an authenticator app at each login. If you lose the app, ask another admin to reset it from the staff screen.")}
        </p>
      )}
    </div>
  );
}
