"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check } from "lucide-react";
import type { PipelineEntry } from "@/lib/pipeline-types";
import type { Lang, T } from "@/lib/i18n";
import { DateTimeSelect } from "@/components/ui/time-select";
import { createTrialFromLeadAction } from "./actions";

export type TrialOptions = { trainers: { id: string; name: string }[]; stores: { id: string; name: string }[] };

/**
 * 新規のお客さま1行から、顧客と体験レッスンを作る欄（2026-12-21 尚樹「ボタン足して」）。
 * 届いたお名前・電話・メールが最初から入る。LINE はお名前が表示名（「naru」など）なので、ここで本名に直してから登録する。
 * WhatsApp から来た方は「英語のお客さま」に最初からチェック（英語の料金を使い始める日＝登録した日）。
 * 同意の記録の「体験レッスンを登録」（master/consents/trial-from-consent.tsx）と同じ作り。
 */
export function TrialFromLead({ e, options, lang, t }: { e: PipelineEntry; options: TrialOptions; lang: Lang; t: T }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(e.name ?? "");
  const [phone, setPhone] = useState(e.phone ?? "");
  const [email, setEmail] = useState(e.email ?? "");
  const [when, setWhen] = useState("");
  const [trainerId, setTrainerId] = useState("");
  const [people, setPeople] = useState("1名");
  const [mode, setMode] = useState("onsite");
  const [location, setLocation] = useState("");
  const [english, setEnglish] = useState(e.source === "whatsapp");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <p className="flex items-center gap-2 flex-wrap text-xs text-emerald-700">
        <span className="inline-flex items-center gap-1"><Check size={13} /> {t("顧客・体験に登録しました", "Client and trial added")}</span>
        <Link href={`/lessons/trial?q=${encodeURIComponent(name.trim())}`} className="font-medium text-blue-600 hover:underline">{t("体験レッスンを見る", "View trial")}</Link>
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-navy-900 text-white hover:opacity-85 transition"
      >
        <CalendarPlus size={13} /> {t("顧客と体験を登録", "Add as client + trial")}
      </button>
    );
  }

  const field = "w-full border border-[var(--portal-line)] bg-white px-2 py-1.5 text-sm";
  const label = "block text-[11px] font-bold text-gray-600 mb-1";
  const fid = (k: string) => `${k}-${e.id}`;

  return (
    <form
      className="border border-[var(--portal-line)] bg-white p-3 space-y-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (pending) return;
        if (!name.trim()) { setError(t("お名前を入れてください", "Please enter the name")); return; }
        if (!when) { setError(t("日時を入れてください", "Please enter the date and time")); return; }
        setError("");
        start(async () => {
          const r = await createTrialFromLeadAction(e.id, {
            fullName: name, phone, email, scheduledAt: when, trainerMemberId: trainerId || undefined, people, location, mode, english,
          });
          if (!r.ok) { setError(r.error); return; }
          setDone(true);
          router.refresh();
        });
      }}
    >
      <p className="text-xs text-gray-600 leading-relaxed">
        {t("顧客と体験レッスンを作ります。お名前は、LINE の表示名のままにせず、本名に直してください。",
          "Creates a client and a trial. Replace a LINE display name with the real name.")}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor={fid("name")}>{t("お名前（必須）", "Name (required)")}</label>
          <input id={fid("name")} type="text" required value={name} onChange={(x) => setName(x.target.value)} maxLength={100} className={field} />
        </div>
        <div>
          <label className={label} htmlFor={fid("phone")}>{t("電話番号", "Phone")}</label>
          <input id={fid("phone")} type="tel" value={phone} onChange={(x) => setPhone(x.target.value)} maxLength={40} className={field} />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor={fid("email")}>{t("メールアドレス（任意・確定メールを送るとき）", "Email (optional — for the confirmation email)")}</label>
          <input id={fid("email")} type="email" value={email} onChange={(x) => setEmail(x.target.value)} maxLength={200} autoComplete="off" className={field} />
        </div>
        <div>
          <label className={label} htmlFor={fid("when")}>{t("日時（必須）", "Date & time (required)")}</label>
          <DateTimeSelect id={fid("when")} required value={when} onChange={setWhen} className={field} />
        </div>
        <div>
          <label className={label} htmlFor={fid("trainer")}>{t("担当トレーナー", "Trainer")}</label>
          <select id={fid("trainer")} value={trainerId} onChange={(x) => setTrainerId(x.target.value)} className={field}>
            <option value="">{t("あとで決める", "Decide later")}</option>
            {options.trainers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor={fid("people")}>{t("人数", "People")}</label>
          <select id={fid("people")} value={people} onChange={(x) => setPeople(x.target.value)} className={field}>
            <option value="1名">{t("1名", "1 person")}</option>
            <option value="2名">{t("2名", "2 people")}</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor={fid("mode")}>{t("実施形態", "Where")}</label>
          <select id={fid("mode")} value={mode} onChange={(x) => setMode(x.target.value)} className={field}>
            <option value="onsite">{t("出張", "On-site")}</option>
            {options.stores.map((s) => <option key={s.id} value={`store:${s.id}`}>{lang === "en" ? `Studio: ${s.name}` : `店舗：${s.name}`}</option>)}
            <option value="online">{t("オンライン", "Online")}</option>
          </select>
        </div>
        {!mode.startsWith("store:") && (
          <div className="sm:col-span-2">
            <label className={label} htmlFor={fid("place")}>{t("場所（任意）", "Location (optional)")}</label>
            <input id={fid("place")} type="text" value={location} onChange={(x) => setLocation(x.target.value)} maxLength={200}
              placeholder={mode === "online" ? t("例：ビデオ通話", "e.g. video call") : t("例：ご自宅（神戸市東灘区）", "e.g. client's home (Higashinada, Kobe)")} className={field} />
          </div>
        )}
        <label className="sm:col-span-2 flex items-start gap-2 text-xs text-gray-700">
          <input type="checkbox" checked={english} onChange={(x) => setEnglish(x.target.checked)} className="mt-0.5" />
          <span>{t("英語のお客さま（英語の料金・英語の確定メール。英語の料金を使い始める日に今日が入ります）",
            "English-speaking client (English prices and emails; today is set as the English price start date)")}</span>
        </label>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-navy-900 text-white hover:opacity-85 transition disabled:opacity-50">
          {pending ? t("登録中...", "Saving...") : t("この内容で登録する", "Add")}
        </button>
        <button type="button" disabled={pending} onClick={() => { setOpen(false); setError(""); }} className="px-3 py-2 text-xs font-medium text-gray-600 hover:text-gray-900">
          {t("やめる", "Cancel")}
        </button>
      </div>
    </form>
  );
}
