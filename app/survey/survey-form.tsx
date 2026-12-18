"use client";

import { useState, useTransition } from "react";
import type { SurveyKind, SurveyLang, SurveyQuestion } from "@/lib/surveys-types";
import { submitSurveyAction, stopSurveysAction } from "./actions";

type Props = {
  token: string;
  lang: SurveyLang;
  kind: SurveyKind;
  name: string;
  trainerName?: string;
  period?: string;
  answered: boolean;
  reviewUrl: string;
  questions: SurveyQuestion[];
};

type Val = number | string | string[];

/** お客様が答える画面（押すだけで答えられる形。必須は満足度だけ） */
export function SurveyForm(p: Props) {
  const en = p.lang === "en";
  const tx = (ja: string, e: string) => (en ? e : ja);
  const [vals, setVals] = useState<Record<string, Val>>({});
  const [done, setDone] = useState(p.answered);
  const [err, setErr] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [pending, start] = useTransition();

  const monthLabel = p.period?.replace(/^(\d{4})-0?(\d{1,2})$/, en ? "$1-$2" : "$2月");

  if (done) {
    return (
      <>
        <Box>
          <p className="text-gold-600 text-xs font-bold tracking-widest mb-1">THANK YOU</p>
          <h1 className="text-lg font-bold mb-2">{tx("ご回答ありがとうございました", "Thank you for your answers")}</h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            {tx("いただいたご意見は、これからのレッスンに活かしてまいります。", "We will use your feedback to make our sessions better.")}
          </p>
        </Box>
        <Box>
          <p className="text-sm font-bold mb-1">{tx("もしよろしければ", "If you have a moment")}</p>
          <p className="text-sm text-gray-600 leading-relaxed mb-3">
            {tx(
              "Google の口コミにも、ご感想をお寄せいただけると嬉しいです。お時間のあるときで構いません。",
              "We would also be grateful for a review on Google, whenever you have time.",
            )}
          </p>
          <a href={p.reviewUrl} target="_blank" rel="noopener" className="block text-center rounded-md border border-gray-300 bg-white text-sm font-bold py-3">
            {tx("Google の口コミを書く", "Write a Google review")}
          </a>
        </Box>
      </>
    );
  }

  const label = (q: SurveyQuestion) => {
    let s = en ? q.label.en : q.label.ja;
    if (q.key === "trainer" && p.trainerName) s = en ? `How are ${p.trainerName}'s explanations and support?` : `担当トレーナー（${p.trainerName}）の説明や対応は、いかがですか？`;
    return s;
  };

  const set = (k: string, v: Val) => setVals((x) => ({ ...x, [k]: v }));

  const submit = () => {
    setErr(null);
    if (typeof vals.satisfaction !== "number") {
      setErr(tx("いちばん上の「満足度」を選んでください。", "Please choose your satisfaction at the top."));
      return;
    }
    start(async () => {
      const r = await submitSurveyAction(p.token, vals);
      if (r.ok || r.reason === "answered") { setDone(true); window.scrollTo(0, 0); return; }
      setErr(tx("送れませんでした。時間をおいて、もう一度お試しください。", "We could not send your answers. Please try again later."));
    });
  };

  return (
    <>
      <Box>
        <h1 className="text-lg font-bold mb-2">
          {p.kind === "trial"
            ? tx("体験レッスンのアンケート", "Trial session survey")
            : tx(`${monthLabel ?? "先月"}のアンケート`, `Monthly survey (${monthLabel ?? ""})`)}
        </h1>
        <p className="text-sm text-gray-600 leading-relaxed">
          {p.name && <>{tx(`${p.name} 様、`, `Dear ${p.name}, `)}</>}
          {p.kind === "trial"
            ? tx("体験レッスンにお越しいただき、ありがとうございました。", "thank you for coming to your trial session.")
            : tx("いつもご利用いただき、ありがとうございます。", "thank you for training with us.")}
          {tx("2分ほどで終わります。答えにくい質問は飛ばしてください（必須は満足度だけです）。", " It takes about 2 minutes. Feel free to skip any question (only the first one is required).")}
        </p>
      </Box>

      {p.questions.map((q, i) => (
        <Box key={q.key}>
          <p className="text-sm font-bold mb-3">
            <span className="text-gold-600 mr-1">Q{i + 1}.</span>{label(q)}
            {"required" in q && q.required && <span className="ml-1 text-xs text-red-600">{tx("必須", "Required")}</span>}
          </p>
          {q.type === "scale" && (
            <>
              <div className={`grid gap-1.5 ${q.max - q.min + 1 > 6 ? "grid-cols-6" : "grid-cols-5"}`}>
                {Array.from({ length: q.max - q.min + 1 }, (_, k) => q.min + k).map((n) => (
                  <button key={n} type="button" onClick={() => set(q.key, n)}
                    className={`rounded-md border py-2.5 text-sm font-bold ${vals[q.key] === n ? "bg-navy-900 text-white border-navy-900" : "bg-white border-gray-300"}`}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[11px] text-gray-500 mt-1.5">
                <span>{q.min}：{en ? q.low.en : q.low.ja}</span>
                <span>{q.max}：{en ? q.high.en : q.high.ja}</span>
              </div>
            </>
          )}
          {q.type === "choice" && (
            <div className="space-y-1.5">
              {q.options.map((o) => (
                <button key={o.ja} type="button" onClick={() => set(q.key, o.ja)}
                  className={`w-full text-left rounded-md border px-3 py-2.5 text-sm ${vals[q.key] === o.ja ? "bg-navy-900 text-white border-navy-900" : "bg-white border-gray-300"}`}>
                  {en ? o.en : o.ja}
                </button>
              ))}
            </div>
          )}
          {q.type === "multi" && (
            <div className="flex flex-wrap gap-1.5">
              {q.options.map((o) => {
                const cur = (vals[q.key] as string[] | undefined) ?? [];
                const on = cur.includes(o.ja);
                return (
                  <button key={o.ja} type="button"
                    onClick={() => set(q.key, on ? cur.filter((x) => x !== o.ja) : [...cur, o.ja])}
                    className={`rounded-full border px-3 py-2 text-sm ${on ? "bg-navy-900 text-white border-navy-900" : "bg-white border-gray-300"}`}>
                    {on ? "✓ " : ""}{en ? o.en : o.ja}
                  </button>
                );
              })}
            </div>
          )}
          {q.type === "text" && (
            <textarea rows={3} maxLength={1000}
              value={(vals[q.key] as string | undefined) ?? ""}
              onChange={(e) => set(q.key, e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              placeholder={tx("自由にお書きください（空欄でも大丈夫です）", "Optional")} />
          )}
        </Box>
      ))}

      {err && <p className="text-sm text-red-600 font-bold">{err}</p>}
      <button type="button" onClick={submit} disabled={pending}
        className="w-full rounded-md bg-navy-900 text-white text-base font-bold py-4 border-b-4 border-gold-500 disabled:opacity-60">
        {pending ? tx("送っています…", "Sending…") : tx("送る", "Send")}
      </button>

      <div className="pt-6 text-center">
        {stopped ? (
          <p className="text-xs text-gray-500">{tx("今後のアンケートは送りません。", "We will not send you surveys any more.")}</p>
        ) : (
          <button type="button" className="text-xs text-gray-500 underline"
            onClick={() => {
              if (!window.confirm(tx("今後、アンケートを受け取らないようにしますか？", "Stop receiving surveys from now on?"))) return;
              start(async () => { const r = await stopSurveysAction(p.token); if (r.ok) setStopped(true); });
            }}>
            {tx("今後アンケートを受け取らない", "Don't send me surveys")}
          </button>
        )}
      </div>
    </>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return <section className="bg-white border border-gray-200 rounded-md px-4 py-4">{children}</section>;
}
