"use client";

import { useRef, useState, useTransition } from "react";
import { useT } from "@/components/i18n/lang-provider";
import { groupKey, type MfaDevice } from "@/lib/mfa-setup";
import { startEnrollAction, verifyCodeAction } from "./actions";

type Enroll = { factorId: string; qr: string; secret: string; uri: string };
type Step = "resume" | "intro" | "app" | "add" | "code" | "done";

const APP_STORE = "https://apps.apple.com/app/google-authenticator/id388497605";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2";
const BIG = "block w-full rounded-xl bg-navy-900 text-white text-center text-base font-bold py-4 disabled:opacity-50";
const SUB = "block w-full rounded-xl border border-gray-300 bg-white text-center text-sm font-bold text-gray-800 py-3 disabled:opacity-50";

/**
 * 2段階認証の画面（2027-01-02 尚樹「めっちゃわかりやすくできるようにしてて」）。
 * はじめての人：①アプリを入れる → ②アプリに登録 → ③6桁を入れる、を1画面に1つずつ。2回目からは③だけ。
 */
export function MfaForm({ name, factorId, pendingId, device: detected }: {
  name: string; factorId: string | null; pendingId: string | null; device: MfaDevice;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [step, setStep] = useState<Step>(factorId ? "code" : pendingId ? "resume" : "intro");
  const [device, setDevice] = useState<MfaDevice>(detected);
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const keyRef = useRef<HTMLParagraphElement>(null);
  const fid = factorId ?? enroll?.factorId ?? pendingId;
  const first = !factorId;

  const go = (s: Step) => { setErr(""); setStep(s); window.scrollTo(0, 0); };

  // 登録用のキーは、②に進むときに1回だけ作る（戻っても同じキーのまま）
  const toAdd = () => {
    if (enroll) { go("add"); return; }
    setErr("");
    start(async () => {
      const r = await startEnrollAction();
      if (r.ok) { setEnroll({ factorId: r.factorId, qr: r.qr, secret: r.secret, uri: r.uri }); go("add"); } else setErr(r.error);
    });
  };

  const copy = async () => {
    if (!enroll) return;
    try { await navigator.clipboard.writeText(enroll.secret); setCopied(true); }
    catch {
      // コピーが使えない画面（アプリの中のブラウザなど）では、文字を選んだ状態にする
      const sel = window.getSelection();
      if (keyRef.current && sel) { const r = document.createRange(); r.selectNodeContents(keyRef.current); sel.removeAllRanges(); sel.addRange(r); }
      setErr(t("コピーできませんでした。上の文字を長押ししてコピーしてください", "Couldn't copy. Press and hold the key above to copy it."));
    }
  };

  const submit = (value: string) => {
    if (!fid || value.length !== 6 || pending) return;
    setErr("");
    start(async () => {
      const r = await verifyCodeAction(fid, value);
      if (!r.ok) { setErr(r.error); setCode(""); return; }
      if (first) go("done"); else window.location.href = "/dashboard";
    });
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const error = err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{err}</p>;
  const foot = <button type="button" onClick={logout} className="w-full pt-1 text-xs text-gray-500 underline">{t("ログアウト", "Log out")}</button>;

  if (step === "done") {
    return (
      <div className="space-y-4 py-4 text-center">
        <p aria-hidden className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-600 text-3xl font-bold text-white">✓</p>
        <h1 className="text-xl font-bold">{t("設定できました", "All set")}</h1>
        <p className="text-left text-sm leading-relaxed text-gray-700">
          {t("この端末では、ふだんはこのまま使えます。ほかのスマホやパソコンでは、もう一度ログインして、アプリの6桁の数字を入れてください。",
            "You can keep using the portal on this device as usual. On any other phone or computer, please log in again and enter the 6-digit code from the app.")}
        </p>
        <p className="rounded-lg bg-gray-100 px-3 py-2 text-left text-sm font-bold text-gray-800">
          {t("アプリと、中の「FIT STAGE」は消さないでください。", "Please don't delete the app or the “FIT STAGE” entry in it.")}
        </p>
        <a href="/dashboard" className={BIG}>{t("ポータルを開く", "Open the portal")}</a>
      </div>
    );
  }

  if (step === "resume") {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">{t("続きから", "Continue setup")}</h1>
        <p className="text-sm leading-relaxed text-gray-700">{t("アプリに「FIT STAGE」は登録できましたか？", "Have you already added “FIT STAGE” to the app?")}</p>
        <button type="button" onClick={() => go("code")} className={BIG}>{t("登録できた → 数字を入れる", "Yes → Enter the code")}</button>
        <button type="button" onClick={() => go("intro")} className={SUB}>{t("まだ・わからない → はじめから", "Not yet → Start again")}</button>
        <p className="text-xs leading-relaxed text-gray-500">{t("はじめからやり直すときは、アプリに前の「FIT STAGE」があれば消してください。", "If you start again, delete any old “FIT STAGE” entry in the app first.")}</p>
        {foot}
      </div>
    );
  }

  if (step === "intro") {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold leading-snug">{t("ログインの守りを強くします", "Let's make your login safer")}</h1>
        <p className="text-sm leading-relaxed text-gray-700">
          {t(`${name} さんは、お客さまやトレーナーの連絡先を見られます。その情報を守るため、パスワードのほかに「6桁の数字」でも確かめます。`,
            `${name}, you can see our clients' and trainers' contact details. To protect them, the portal now asks for a 6-digit code as well as your password.`)}
        </p>
        <ol className="space-y-2">
          {[
            t("スマホに、無料のアプリを入れる", "Install a free app on your phone"),
            t("アプリに「FIT STAGE」を登録する", "Add “FIT STAGE” to the app"),
            t("アプリに出た6桁の数字を入れる", "Enter the 6-digit code from the app"),
          ].map((s, i) => (
            <li key={s} className="flex items-center gap-3 rounded-xl bg-gray-50 px-3 py-3 text-sm font-bold text-gray-900"><Num n={i + 1} />{s}</li>
          ))}
        </ol>
        <p className="text-sm text-gray-700">{t("設定は最初の1回だけ。3分ほどで終わります。", "You only set this up once. It takes about 3 minutes.")}</p>
        <button type="button" onClick={() => go("app")} className={BIG}>{t("はじめる", "Start")}</button>
        {foot}
      </div>
    );
  }

  if (step === "app") {
    return (
      <div className="space-y-4">
        <Head n={1} title={t("アプリを入れる", "Install the app")} t={t} />
        <p className="text-sm leading-relaxed text-gray-700">
          {t("「Google Authenticator」という無料のアプリです。もう入っていれば、そのまま次へ進んでください。", "It's a free app called Google Authenticator. If you already have it, go straight to the next step.")}
        </p>
        {device !== "android" && <a href={APP_STORE} target="_blank" rel="noreferrer" className={SUB}>{device === "pc" ? t("iPhone の方：App Store で入れる", "iPhone: get it on the App Store") : t("App Store を開く", "Open the App Store")}</a>}
        {device !== "iphone" && <a href={PLAY_STORE} target="_blank" rel="noreferrer" className={SUB}>{device === "pc" ? t("Android の方：Google Play で入れる", "Android: get it on Google Play") : t("Google Play を開く", "Open Google Play")}</a>}
        {device === "pc" && <p className="text-xs text-gray-500">{t("アプリは、パソコンではなくスマホに入れます。", "Install it on your phone, not on this computer.")}</p>}
        <p className="rounded-lg bg-gray-100 px-3 py-2 text-xs leading-relaxed text-gray-700">
          {t("アプリを開いてログインを聞かれたら、「アカウントなしで使用」を選んで大丈夫です。", "If the app asks you to sign in, you can choose “Use without an account”.")}
        </p>
        {error}
        <button type="button" disabled={pending} onClick={toAdd} className={BIG}>{pending ? t("準備しています…", "Preparing…") : t("アプリを入れた → 次へ", "I have the app → Next")}</button>
        {foot}
      </div>
    );
  }

  if (step === "add" && enroll) {
    return (
      <div className="space-y-4">
        <Head n={2} title={t("アプリに登録する", "Add FIT STAGE to the app")} t={t} />
        {device === "pc" ? (
          <>
            <Lines items={[
              t("スマホで Google Authenticator を開く", "Open Google Authenticator on your phone"),
              t("「＋」を押して「QRコードをスキャン」を選ぶ", "Tap “+” and choose “Scan a QR code”"),
              t("下の QR コードにスマホを向ける", "Point your phone at the QR code below"),
            ]} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enroll.qr} alt={t("登録用の QR コード", "Setup QR code")} className="mx-auto h-52 w-52 rounded border border-gray-200 bg-white" />
            <button type="button" onClick={() => setDevice("iphone")} className="w-full text-xs text-gray-600 underline">{t("スマホ1台だけで登録する・QR が読めない", "Using only one phone, or the QR code won't scan")}</button>
          </>
        ) : (
          <>
            {device === "android" && (
              <>
                <a href={enroll.uri} className={BIG}>{t("アプリを開いて登録する", "Open the app and add it")}</a>
                <p className="text-xs text-gray-500">{t("登録できたら、この画面に戻って「登録した → 次へ」を押してください。アプリが開かないときは、下の順番で登録できます。", "Once it's added, come back here and tap “Added → Next”. If the app doesn't open, follow the steps below.")}</p>
              </>
            )}
            <div className="rounded-xl border border-gray-200 p-3 space-y-2">
              <p className="text-xs font-bold text-gray-600">{t("登録用のキー", "Your setup key")}</p>
              <p ref={keyRef} className="select-all break-words text-center font-mono text-base leading-relaxed text-gray-900">{groupKey(enroll.secret)}</p>
              <button type="button" onClick={copy} className={copied ? `${SUB} !border-green-600 !text-green-700` : SUB}>{copied ? t("✓ コピーしました", "✓ Copied") : t("キーをコピーする", "Copy the key")}</button>
            </div>
            <Lines items={[
              t("上の「キーをコピーする」を押す", "Tap “Copy the key” above"),
              t("Google Authenticator を開いて「＋」を押す", "Open Google Authenticator and tap “+”"),
              t("「セットアップキーを入力」を選ぶ", "Choose “Enter a setup key”"),
              t("アカウントに「FIT STAGE」と書き、キーの欄に貼り付ける", "Type “FIT STAGE” as the account and paste the key"),
              t("「追加」を押して、この画面に戻る", "Tap “Add”, then come back here"),
            ]} />
            <p className="text-xs text-gray-500">{t("キーは、人に見せたり送ったりしないでください。", "Don't show or send this key to anyone.")}</p>
          </>
        )}
        {error}
        <button type="button" onClick={() => go("code")} className={device === "android" ? SUB : BIG}>{t("登録した → 次へ", "Added → Next")}</button>
        <button type="button" onClick={() => go("app")} className="w-full text-xs text-gray-500 underline">{t("1つ前に戻る", "Back")}</button>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(code); }}>
      {first ? <Head n={3} title={t("6桁の数字を入れる", "Enter the 6-digit code")} t={t} /> : <h1 className="text-xl font-bold">{t("6桁の数字を入れてください", "Enter your 6-digit code")}</h1>}
      <p className="text-sm leading-relaxed text-gray-700">{t("スマホの Google Authenticator（認証アプリ）を開くと、「FIT STAGE」の所に数字が出ています。", "Open Google Authenticator (your authenticator app). The code is shown under “FIT STAGE”.")}</p>
      <div aria-hidden className="mx-auto w-56 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
        <p className="text-[11px] text-gray-500">FIT STAGE</p>
        <p className="font-mono text-2xl tracking-wider text-gray-400">123 456</p>
        <p className="text-right text-[10px] text-gray-400">{t("アプリの見え方（例）", "How it looks (example)")}</p>
      </div>
      <input
        aria-label={t("6桁の数字", "6-digit code")} inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} disabled={pending} placeholder="000000"
        onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) submit(v); }}
        className="w-full rounded-xl border-2 border-gray-400 py-3 text-center font-mono text-3xl tracking-[0.3em] text-gray-900 placeholder:text-gray-300"
      />
      {error}
      <button disabled={pending || code.length !== 6} className={BIG}>{pending ? t("確かめています…", "Checking…") : first ? t("完了する", "Finish") : t("ポータルを開く", "Open the portal")}</button>
      <p className="text-xs leading-relaxed text-gray-500">{t("数字は30秒ごとに変わります。変わる直前なら、新しい数字を待って入れてください。", "The code changes every 30 seconds. If it's about to change, wait for the new one.")}</p>
      {first
        ? <button type="button" onClick={() => go(enroll ? "add" : "intro")} className="w-full text-xs text-gray-500 underline">{enroll ? t("1つ前に戻る", "Back") : t("はじめからやり直す", "Start again")}</button>
        : <p className="rounded-lg bg-gray-100 px-3 py-2 text-xs leading-relaxed text-gray-700">{t("スマホを替えた・アプリを消したときは、坂根さんに「2段階認証をやり直したい」と伝えてください。", "Changed your phone or deleted the app? Ask Naoki to reset your two-step login.")}</p>}
      {foot}
    </form>
  );
}

type T = ReturnType<typeof useT>;

function Num({ n }: { n: number }) {
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white">{n}</span>;
}

/** 「3つのうち○つ目」の帯と題 */
function Head({ n, title, t }: { n: number; title: string; t: T }) {
  return (
    <div>
      <div className="mb-3 flex gap-1.5" aria-hidden>{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= n ? "bg-gold-500" : "bg-gray-200"}`} />)}</div>
      <p className="text-xs font-bold text-gray-500">{t(`3つのうち ${n} つ目`, `Step ${n} of 3`)}</p>
      <h1 className="text-xl font-bold">{title}</h1>
    </div>
  );
}

function Lines({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2.5">
      {items.map((s, i) => <li key={s} className="flex items-start gap-2.5 text-sm font-bold leading-relaxed text-gray-900"><Num n={i + 1} /><span className="pt-0.5">{s}</span></li>)}
    </ol>
  );
}
