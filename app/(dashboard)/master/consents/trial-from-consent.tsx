"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, Link2 } from "lucide-react";
import type { ConsentRecord } from "@/lib/consent-records-types";
import { createTrialFromConsentAction, linkConsentToTrialAction } from "./actions";
import type { LinkableTrial } from "./consents-client";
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
export function TrialFromConsent({ record, trainers, stores = [], trials = [] }: { record: ConsentRecord; trainers: { id: string; name: string }[]; stores?: { id: string; name: string }[]; trials?: LinkableTrial[] }) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const [open, setOpen] = useState(false);
  // 「登録ずみの体験につなぐ」の欄（2026-12-22）
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkTarget, setLinkTarget] = useState(""); // "<体験のid>|main" か "<体験のid>|pair"
  const [rename, setRename] = useState(true);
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
        <span className="inline-flex items-center gap-1"><Check size={13} /> {tt("顧客・体験とつながっています", "Linked to the client and trial")}</span>
        <Link href={trialHref} className={linkClass}>{tt("体験レッスンを見る", "View trial")}</Link>
      </p>
    );
  }

  // つなぐ先の候補：体験ごとに、まだ同意とつながっていない人（2名の体験なら1人ずつ）
  const targets = trials.flatMap((t) => {
    const out: { value: string; label: string; currentName: string }[] = [];
    const when = jstLabel(t.scheduledAt);
    const tail = [t.trainerName, t.location].filter(Boolean).join("／");
    if (!t.mainLinked) out.push({ value: `${t.id}|main`, label: `${when} ${t.customerName}${t.pairName ? tt("（2名）", " (pair)") : ""}${tail ? `／${tail}` : ""}`, currentName: t.customerName });
    if (t.pairName && !t.pairLinked) out.push({ value: `${t.id}|pair`, label: `${when} ${t.pairName}${tt("（2人目）", " (2nd person)")}${tail ? `／${tail}` : ""}`, currentName: t.pairName });
    return out;
  });
  const chosen = targets.find((x) => x.value === linkTarget);

  if (linkOpen) {
    const field = "w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-blue-300";
    return (
      <form
        className="mt-3 rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          if (!chosen) { setError(tt("つなぐ体験を選んでください", "Please choose a trial")); return; }
          setError("");
          const [trialId, who] = chosen.value.split("|");
          start(async () => {
            const r = await linkConsentToTrialAction(record.id, { trialId, who: who === "pair" ? "pair" : "main", rename: rename && chosen.currentName !== name });
            if (!r.ok) { setError(r.error); return; }
            setDone(true);
            router.refresh();
          });
        }}
      >
        <p className="text-xs text-gray-600 leading-relaxed">
          {tt("LINE などで先に登録した体験に、この同意をつなぎます。新しい顧客は作りません。電話・メール・生年月日は、顧客の欄が空のときだけ入ります。",
              "Links this consent to a trial you already added (e.g. from LINE). No new client is created. Phone, email and date of birth are filled in only where the client's fields are empty.")}
        </p>
        <div>
          <label className="block text-[11px] font-semibold text-gray-500 mb-1" htmlFor={`link-${record.id}`}>{tt("つなぐ体験（3日前〜30日先・同意がまだの人）", "Trial to link (3 days ago to 30 days ahead, no consent yet)")}</label>
          <select id={`link-${record.id}`} value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)} className={field}>
            <option value="">{tt("選んでください", "Choose")}</option>
            {targets.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
          {targets.length === 0 && <p className="mt-1 text-[11px] text-gray-500">{tt("候補がありません。先に体験レッスンの画面で体験を登録してください。", "No trials to link. Add the trial on the trial page first.")}</p>}
        </div>
        {chosen && chosen.currentName !== name && (
          <label className="flex items-start gap-2 text-xs text-gray-700">
            <input type="checkbox" checked={rename} onChange={(e) => setRename(e.target.checked)} className="mt-0.5" />
            <span>{lang === "en" ? `Change the client's name to "${name}" (now: ${chosen.currentName})` : `顧客の名前を「${name}」に直す（いま：${chosen.currentName}）`}</span>
          </label>
        )}
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex items-center gap-2">
          <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-900 text-white hover:opacity-85 transition disabled:opacity-50">
            {pending ? tt("つないでいます...", "Linking...") : tt("この体験につなぐ", "Link to this trial")}
          </button>
          <button type="button" disabled={pending} onClick={() => { setLinkOpen(false); setError(""); }} className="px-3 py-2 rounded-xl text-xs font-medium text-gray-600 hover:text-gray-900">
            {tt("やめる", "Cancel")}
          </button>
        </div>
      </form>
    );
  }

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-gray-900 text-white hover:opacity-85 transition"
        >
          <CalendarPlus size={13} /> {tt("体験レッスンを登録（新しいお客さま）", "Add trial (new client)")}
        </button>
        <button
          type="button"
          onClick={() => setLinkOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 transition"
        >
          <Link2 size={13} /> {tt("登録ずみの体験につなぐ", "Link to an existing trial")}
        </button>
      </div>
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

/** 日本時間で「12/22(火) 21:00」 */
function jstLabel(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const w = "日月火水木金土"[d.getUTCDay()];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${w}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
