"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check } from "lucide-react";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { createTrialFromConsentAction } from "./actions";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";
import { DateTimeSelect } from "@/components/ui/time-select";

/**
 * 同意の記録1件から、顧客と体験レッスンを作る小さな欄。
 * 実施形態は 出張／店舗（店舗マスタから）／オンライン を選べる（2026-12-14 尚樹「ここから出張しか登録できひん。不便」）。
 * メールアドレスは、同意ボタンで届いていれば最初から入っている（2026-12-19 から同意ボタンでもメールを聞く）。前に届いた記録には無いので、確定メールを送るときはここで入れる。
 * 顧客とつながっていない記録（＝同意ボタンで届いた分）にだけ「体験レッスンを登録」が出る。
 * つながっている記録には、体験レッスンの画面へのリンクを出す。
 */
export function TrialFromConsent({ record, trainers, stores = [] }: { record: ConsentRecord; trainers: { id: string; name: string }[]; stores?: { id: string; name: string }[] }) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const [trainerId, setTrainerId] = useState("");
  const [people, setPeople] = useState("1名");
  const [location, setLocation] = useState("");
  // 実施形態："onsite"・"online"・"store:<店舗のid>"
  const [mode, setMode] = useState("onsite");
  const [email, setEmail] = useState(record.email ?? "");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  // 体験の画面で探すときの名前（「受ける方（ご記入：書いた方）」なら、受ける方だけ）
  const name = record.fullName.replace(/（ご記入：.+）$/, "").trim();
  const trialHref = `/lessons/trial?q=${encodeURIComponent(name)}`;
  const linkClass = "inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline";

  // 体験予約・初回フォーム・入会フォームから届いた記録は、送信のときに顧客・体験（または入会申込書）ができている。
  // ここで登録するのは、同意ボタンで届いた記録だけ。
  if (!record.form.includes("同意ボタン")) return null;

  if (record.customerId || done) {
    return (
      <p className="mt-3 flex items-center gap-2 flex-wrap text-xs text-emerald-700">
        <span className="inline-flex items-center gap-1"><Check size={13} /> {tt("顧客・体験に登録済み", "Client and trial added")}</span>
        <Link href={trialHref} className={linkClass}>{tt("体験レッスンを見る", "View trial")}</Link>
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-gray-900 text-white hover:opacity-85 transition"
      >
        <CalendarPlus size={13} /> {tt("体験レッスンを登録", "Add trial")}
      </button>
    );
  }

  const field = "w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-blue-300";
  const label = "block text-[11px] font-semibold text-gray-500 mb-1";

  return (
    <form
      className="mt-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (!when) { setError(tt("日時を入れてください", "Please enter the date and time")); return; }
        setError("");
        start(async () => {
          const r = await createTrialFromConsentAction(record.id, {
            scheduledAt: when, trainerMemberId: trainerId || undefined, people, location, mode, email,
          });
          if (!r.ok) { setError(r.error); return; }
          setDone(true);
          router.refresh();
        });
      }}
    >
      <p className="text-xs text-gray-600 leading-relaxed">
        {lang === "en"
          ? `Creates a client "${name}" and a trial. The name and phone number are copied as received.`
          : `「${name}」様の顧客と、体験レッスンを作ります。お名前と電話番号は、届いた内容がそのまま入ります。`}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor={`when-${record.id}`}>{tt("日時（必須）", "Date & time (required)")}</label>
          <DateTimeSelect id={`when-${record.id}`} required value={when} onChange={setWhen} className={field} />
        </div>
        <div>
          <label className={label} htmlFor={`trainer-${record.id}`}>{tt("担当トレーナー", "Trainer")}</label>
          <select id={`trainer-${record.id}`} value={trainerId} onChange={(e) => setTrainerId(e.target.value)} className={field}>
            <option value="">{tt("あとで決める", "Decide later")}</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor={`people-${record.id}`}>{tt("人数", "People")}</label>
          <select id={`people-${record.id}`} value={people} onChange={(e) => setPeople(e.target.value)} className={field}>
            <option value="1名">{tt("1名", "1 person")}</option>
            <option value="2名">{tt("2名", "2 people")}</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor={`mode-${record.id}`}>{tt("実施形態", "Where")}</label>
          <select id={`mode-${record.id}`} value={mode} onChange={(e) => setMode(e.target.value)} className={field}>
            <option value="onsite">{tt("出張", "On-site")}</option>
            {stores.map((s) => <option key={s.id} value={`store:${s.id}`}>{tt(`店舗：${s.name}`, `Studio: ${s.name}`)}</option>)}
            <option value="online">{tt("オンライン", "Online")}</option>
          </select>
        </div>
        {!mode.startsWith("store:") && (
          <div>
            <label className={label} htmlFor={`place-${record.id}`}>{tt("場所（任意）", "Location (optional)")}</label>
            <input id={`place-${record.id}`} type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={mode === "online" ? tt("例：Zoom", "e.g. Zoom") : tt("例：ご自宅（尼崎市）", "e.g. client's home (Amagasaki)")} maxLength={200} className={field} />
          </div>
        )}
        <div className="sm:col-span-2">
          <label className={label} htmlFor={`email-${record.id}`}>{tt("メールアドレス（任意・確定メールを送るとき）", "Email (optional — for the confirmation email)")}</label>
          <input id={`email-${record.id}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="info@example.com" maxLength={200} autoComplete="off" className={field} />
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-900 text-white hover:opacity-85 transition disabled:opacity-50">
          {pending ? tt("登録中...", "Saving...") : tt("この内容で登録する", "Add trial")}
        </button>
        <button type="button" disabled={pending} onClick={() => { setOpen(false); setError(""); }} className="px-3 py-2 rounded-xl text-xs font-medium text-gray-600 hover:text-gray-900">
          {tt("やめる", "Cancel")}
        </button>
      </div>
      <p className="text-[11px] text-gray-500 leading-relaxed">
        {tt("店舗を選ぶと、場所と店舗の利用料は店舗マスタのとおりに入ります。体験料金は実施形態で決まります（店舗 6,600円・出張 9,900円。2名はそれぞれの2名の額）。メールアドレスは、確定メールを送るときに入れてください（入会フォームを書いてもらえば、そのときにも入ります）。", "Choosing a studio fills in the location and studio fee from the studio list. The trial price follows the type (studio ¥6,600 / on-site ¥9,900; pair prices for 2 people). Add an email if you want to send the confirmation email (it is also filled in when they submit the membership form).")}
      </p>
    </form>
  );
}
