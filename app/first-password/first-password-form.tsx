"use client";

import { useState, useTransition } from "react";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { passwordProblem } from "@/lib/password-rules";
import { toEnglishError } from "@/lib/action-errors-en";
import { setFirstPasswordAction } from "./actions";

export function FirstPasswordForm({ name, email }: { name: string; email: string }) {
  const t = useT();
  const lang = useLang();
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const problem = next ? passwordProblem(next, email) : null;
  const hint = problem && (lang === "en" ? toEnglishError(problem) : problem);
  const mismatch = !!conf && next !== conf;
  const input = "mt-1 w-full px-3.5 py-3 rounded-xl border border-gray-300 text-base";

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">{t("自分のパスワードを決める", "Set your own password")}</h1>
      <p className="text-sm text-gray-700 leading-relaxed">
        {t(`${name} さん、今は最初のパスワードのままです。お客さまの情報を守るため、自分だけのパスワードに変えると、ポータルが使えます。`,
          `${name}, you are still using your first password. To keep our clients' information safe, please set your own password to continue.`)}
      </p>
      <form className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault(); setError("");
          start(async () => {
            const r = await setFirstPasswordAction(next, conf);
            if (r.ok) window.location.href = "/dashboard"; else setError(r.error);
          });
        }}>
        {/* パスワードを覚える機能が、だれのパスワードかを分かるように */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <label className="block text-sm font-semibold text-gray-700">{t("新しいパスワード", "New password")}
          <input type={show ? "text" : "password"} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} required />
        </label>
        <p className={`text-xs ${hint ? "text-amber-700" : "text-gray-500"}`}>
          {hint || t("8文字以上。英字と数字をまぜてください。", "At least 8 characters. Mix letters and numbers.")}
        </p>
        <label className="block text-sm font-semibold text-gray-700">{t("もう一度", "Type it again")}
          <input type={show ? "text" : "password"} autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} className={input} required />
        </label>
        {mismatch && <p className="text-xs text-amber-700">{t("2つのパスワードが違います", "The two passwords don't match")}</p>}
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("文字を表示する", "Show characters")}
        </label>
        {error && <p className="text-sm font-bold text-red-600">{error}</p>}
        <button disabled={pending || !!problem || !next || next !== conf} className="w-full rounded-xl bg-navy-900 text-white font-bold py-3 disabled:opacity-50">
          {pending ? t("保存しています…", "Saving…") : t("このパスワードに決める", "Save and continue")}
        </button>
      </form>
      <button type="button" onClick={logout} className="w-full text-xs text-gray-500 underline">{t("ログアウト", "Log out")}</button>
    </div>
  );
}
