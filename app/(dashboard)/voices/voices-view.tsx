"use client";

import { useMemo, useState, useTransition } from "react";
import { useT } from "@/components/i18n/lang-provider";
import { questionsFor, type SurveyKind, type SurveyAnswers, type SurveyLang } from "@/lib/surveys-types";
import { markSentAction, setOptOutAction, skipSurveyAction } from "./actions";

export type VoiceItem = {
  id: string;
  kind: SurveyKind;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  period?: string;
  trainerMemberId?: string;
  trainerName?: string;
  lang: SurveyLang;
  createdAt: string;
  sentAt?: string;
  sentVia?: "email" | "line";
  answeredAt?: string;
  answers?: SurveyAnswers;
  satisfaction?: number;
  nps?: number;
  trainerScore?: number;
  trialAt?: string;
  url: string;
  chatText: string;
};

const jstDay = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
const jstMonth = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 7);
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
/** すすめたい度（0〜10）の物差し：9〜10の割合 − 0〜6の割合 */
const npsScore = (xs: number[]) => (xs.length ? Math.round(((xs.filter((x) => x >= 9).length - xs.filter((x) => x <= 6).length) / xs.length) * 100) : null);

export function VoicesView({ items, optedOut, tableMissing, now }: {
  items: VoiceItem[]; optedOut: { id: string; name: string }[]; tableMissing: boolean; now: number;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<"all" | "trial" | "monthly" | "low">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const kindLabel = (i: VoiceItem) =>
    i.kind === "trial"
      ? t(`体験（${jstDay(i.trialAt ?? i.createdAt)}）`, `Trial (${jstDay(i.trialAt ?? i.createdAt)})`)
      : t(`月1回（${(i.period ?? "").replace(/^\d{4}-0?/, "")}月分）`, `Monthly (${i.period ?? ""})`);

  // メールが無い・送れなかったので、LINE・WhatsApp で送るもの（2週間以内に作ったもの）
  const toSend = items.filter((i) => !i.sentAt && !i.answeredAt && now - new Date(i.createdAt).getTime() < 14 * 24 * 3600 * 1000);
  const answered = items.filter((i) => i.answeredAt);
  const waiting = items.filter((i) => i.sentAt && !i.answeredAt);

  const shown = answered.filter((i) =>
    filter === "all" ? true : filter === "low" ? (i.satisfaction ?? 5) <= 2 : i.kind === filter);

  // まとめ（作った月ごと、直近3か月）
  const months = useMemo(() => {
    const ms = [...new Set(items.map((i) => jstMonth(i.createdAt)))].sort().reverse().slice(0, 3);
    return ms.map((m) => {
      const inM = items.filter((i) => jstMonth(i.createdAt) === m);
      const tr = inM.filter((i) => i.kind === "trial"), mo = inM.filter((i) => i.kind === "monthly");
      const sat = (xs: VoiceItem[]) => avg(xs.map((i) => i.satisfaction).filter((x): x is number => typeof x === "number"));
      return {
        month: m,
        trialSent: tr.filter((i) => i.sentAt).length, trialAns: tr.filter((i) => i.answeredAt).length, trialSat: sat(tr),
        monSent: mo.filter((i) => i.sentAt).length, monAns: mo.filter((i) => i.answeredAt).length, monSat: sat(mo),
        nps: npsScore(mo.map((i) => i.nps).filter((x): x is number => typeof x === "number")),
      };
    });
  }, [items]);

  // トレーナーごと（答えのあるもの）
  const trainers = useMemo(() => {
    const g = new Map<string, { name: string; sat: number[]; score: number[] }>();
    for (const i of answered) {
      if (!i.trainerMemberId) continue;
      const x = g.get(i.trainerMemberId) ?? { name: i.trainerName ?? "?", sat: [], score: [] };
      if (typeof i.satisfaction === "number") x.sat.push(i.satisfaction);
      if (typeof i.trainerScore === "number") x.score.push(i.trainerScore);
      g.set(i.trainerMemberId, x);
    }
    return [...g.values()].sort((a, b) => b.sat.length - a.sat.length);
  }, [answered]);

  // 体験で「知ったきっかけ」
  const sources = useMemo(() => {
    const c = new Map<string, number>();
    for (const i of answered) if (i.kind === "trial" && typeof i.answers?.source === "string") c.set(i.answers.source, (c.get(i.answers.source) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [answered]);

  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1500); } catch { /* 古い端末 */ }
  };

  if (tableMissing) {
    return <p className="text-sm text-red-600">{t("アンケートの表がまだありません（SQL を流してください）", "The survey table is missing")}</p>;
  }

  const card = "bg-white border border-gray-200 rounded-lg p-4";
  const btn = "rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold disabled:opacity-50";

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold">{t("お客さまの声（アンケート）", "Customer feedback (surveys)")}</h1>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          {t(
            "体験の当日の夜と、毎月1日（前の月にレッスンを受けたお客様）に、メールで自動で送ります。メールが無いお客様は、下の「LINE で送る」から送ってください。満足度が2以下・「ご紹介したい方がいる」は LINE でお知らせします。",
            "Surveys go out by email automatically on the evening of a trial and on the 1st of each month (for clients who trained last month). Clients without email appear under \"Send by LINE\". Low scores (2 or less) and referral offers are sent to you on LINE.",
          )}
        </p>
      </div>

      {/* LINE で送る */}
      <section className={card}>
        <h2 className="text-sm font-bold mb-2">
          {t("LINE・WhatsApp で送る", "Send by LINE / WhatsApp")}
          <span className="ml-2 text-xs font-normal text-gray-500">{toSend.length}{t("件", "")}</span>
        </h2>
        {toSend.length === 0 ? (
          <p className="text-xs text-gray-500">{t("いまは送るものがありません。", "Nothing to send right now.")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {toSend.map((i) => (
              <li key={i.id} className="py-2.5 flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[180px]">
                  <p className="text-sm font-bold">{i.customerName} {t("様", "")}{i.lang === "en" && <span className="ml-1 text-[11px] text-blue-700">English</span>}</p>
                  <p className="text-xs text-gray-500">{kindLabel(i)}{i.trainerName ? `・${i.trainerName}` : ""}{i.customerEmail ? t("・メールが送れませんでした", "・email failed") : ""}</p>
                </div>
                <button className={btn} onClick={() => copy(`m-${i.id}`, i.chatText)}>{copied === `m-${i.id}` ? t("コピーしました", "Copied") : t("文をコピー", "Copy message")}</button>
                <button className={btn} onClick={() => copy(`u-${i.id}`, i.url)}>{copied === `u-${i.id}` ? t("コピーしました", "Copied") : t("リンクだけ", "Link only")}</button>
                <button className={`${btn} bg-navy-900 text-white border-navy-900`} disabled={pending}
                  onClick={() => start(async () => { await markSentAction(i.id); })}>{t("送った", "Sent")}</button>
                <button className={`${btn} text-gray-500`} disabled={pending}
                  onClick={() => { if (window.confirm(t("このアンケートは送らないことにしますか？", "Skip this survey?"))) start(async () => { await skipSurveyAction(i.id); }); }}>
                  {t("送らない", "Skip")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* まとめ */}
      <section className={card}>
        <h2 className="text-sm font-bold mb-3">{t("まとめ（アンケートを作った月ごと）", "Summary by month")}</h2>
        {months.length === 0 ? (
          <p className="text-xs text-gray-500">{t("まだアンケートがありません。", "No surveys yet.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500">
                <tr><th className="text-left py-1">{t("月", "Month")}</th><th>{t("体験 送った／答えた", "Trial sent / answered")}</th><th>{t("体験の満足度", "Trial satisfaction")}</th><th>{t("月1回 送った／答えた", "Monthly sent / answered")}</th><th>{t("月1回の満足度", "Monthly satisfaction")}</th><th>{t("すすめたい度", "NPS")}</th></tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month} className="border-t border-gray-100 text-center">
                    <td className="text-left py-1.5">{m.month}</td>
                    <td>{m.trialSent}／{m.trialAns}</td>
                    <td>{m.trialSat ?? "—"}</td>
                    <td>{m.monSent}／{m.monAns}</td>
                    <td>{m.monSat ?? "—"}</td>
                    <td>{m.nps ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-gray-500 mt-2">
              {t("満足度は5点満点の平均。すすめたい度は「9〜10点の割合 − 0〜6点の割合」（−100〜100）。",
                "Satisfaction is the average out of 5. NPS = % of 9–10 minus % of 0–6 (−100 to 100).")}
              {waiting.length > 0 && t(`　送ったがまだ答えていない：${waiting.length}件`, `  Sent, not answered yet: ${waiting.length}`)}
            </p>
          </div>
        )}
        {(trainers.length > 0 || sources.length > 0) && (
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            {trainers.length > 0 && (
              <div>
                <p className="text-xs font-bold text-gray-600 mb-1">{t("トレーナーごと", "By trainer")}</p>
                <ul className="text-sm space-y-0.5">
                  {trainers.map((x) => (
                    <li key={x.name} className="flex justify-between gap-2">
                      <span>{x.name}</span>
                      <span className="text-gray-600">
                        {t("満足度", "Sat.")} {avg(x.sat) ?? "—"}{x.score.length ? t(`・対応 ${avg(x.score)}`, ` · support ${avg(x.score)}`) : ""}
                        <span className="text-gray-400 ml-1">({x.sat.length})</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sources.length > 0 && (
              <div>
                <p className="text-xs font-bold text-gray-600 mb-1">{t("知ったきっかけ（体験）", "How trial clients found us")}</p>
                <ul className="text-sm space-y-0.5">
                  {sources.map(([s, n]) => (<li key={s} className="flex justify-between"><span>{s}</span><span className="text-gray-600">{n}</span></li>))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 回答の一覧 */}
      <section className={card}>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h2 className="text-sm font-bold mr-2">{t("回答", "Answers")}<span className="ml-2 text-xs font-normal text-gray-500">{answered.length}{t("件", "")}</span></h2>
          {(["all", "trial", "monthly", "low"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1 text-xs border ${filter === f ? "bg-navy-900 text-white border-navy-900" : "bg-white border-gray-300"}`}>
              {f === "all" ? t("すべて", "All") : f === "trial" ? t("体験", "Trial") : f === "monthly" ? t("月1回", "Monthly") : t("満足度2以下", "Score ≤ 2")}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="text-xs text-gray-500">{t("まだ回答がありません。", "No answers yet.")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((i) => {
              const qs = questionsFor(i.kind);
              const low = (i.satisfaction ?? 5) <= 2;
              const comment = typeof i.answers?.comment === "string" ? i.answers.comment : "";
              return (
                <li key={i.id} className="py-2.5">
                  <button className="w-full text-left" onClick={() => setOpen(open === i.id ? null : i.id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-bold rounded px-1.5 py-0.5 ${low ? "bg-red-100 text-red-700" : "bg-gold-50 text-gold-600"}`}>
                        {t("満足度", "Sat.")} {i.satisfaction ?? "—"}
                      </span>
                      <span className="text-sm font-bold">{i.customerName} {t("様", "")}</span>
                      <span className="text-xs text-gray-500">{kindLabel(i)}{i.trainerName ? `・${i.trainerName}` : ""}・{t("回答", "answered")} {jstDay(i.answeredAt)}</span>
                    </div>
                    {comment && <p className="text-xs text-gray-600 mt-1 line-clamp-2">「{comment}」</p>}
                  </button>
                  {open === i.id && (
                    <dl className="mt-2 grid gap-1 text-xs bg-gray-50 rounded p-3">
                      {qs.map((q) => {
                        const v = i.answers?.[q.key];
                        if (v === undefined) return null;
                        const shownV = Array.isArray(v) ? v.join("・") : q.type === "scale" ? `${v}／${q.max}` : String(v);
                        return (
                          <div key={q.key} className="grid grid-cols-[1fr_auto] sm:grid-cols-[18rem_1fr] gap-2">
                            <dt className="text-gray-500">{q.label.ja}</dt>
                            <dd className="font-semibold whitespace-pre-wrap">{shownV}</dd>
                          </div>
                        );
                      })}
                      <div className="pt-2">
                        <button className={`${btn} text-gray-500`} disabled={pending}
                          onClick={() => { if (window.confirm(t("このお客様には、今後アンケートを送らないようにしますか？", "Stop surveys for this client?"))) start(async () => { await setOptOutAction(i.customerId, true); }); }}>
                          {t("このお客様には今後送らない", "Stop surveys for this client")}
                        </button>
                      </div>
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 止めているお客様 */}
      {optedOut.length > 0 && (
        <section className={card}>
          <h2 className="text-sm font-bold mb-2">{t("アンケートを止めているお客様", "Clients who don't receive surveys")}</h2>
          <ul className="divide-y divide-gray-100">
            {optedOut.map((c) => (
              <li key={c.id} className="py-2 flex items-center justify-between gap-2">
                <span className="text-sm">{c.name} {t("様", "")}</span>
                <button className={btn} disabled={pending} onClick={() => start(async () => { await setOptOutAction(c.id, false); })}>{t("送るに戻す", "Resume")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
