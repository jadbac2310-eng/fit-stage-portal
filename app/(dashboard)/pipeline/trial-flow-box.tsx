"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { cn } from "@/lib/cn";
import { flowMonthKey, sumFlowMonths, type FlowNext, type TrialFlowDone, type TrialFlowMonth, type TrialFlowRow } from "@/lib/trial-flow";

/**
 * 日程が決まった人の「体験までの流れ」（2026-12-29 尚樹「どこから来たとしても一つにまとまって、その一連の流れで管理できるように」）。
 * 新規のお客さまの画面の上に出す。HP の体験予約フォーム・電話・LINE・同意の記録、どこから入った体験でも同じ形で並ぶ。
 * 見るだけの箱（送る・直すは、それぞれの画面へのボタンで行く）。
 */

const WD_JA = ["日", "月", "火", "水", "木", "金", "土"];
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function when(iso: string, en: boolean): string {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  const hm = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  return en
    ? `${WD_EN[d.getUTCDay()]} ${d.getUTCMonth() + 1}/${d.getUTCDate()} ${hm}`
    : `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD_JA[d.getUTCDay()]}) ${hm}`;
}

function md(iso: string): string {
  const d = new Date(Date.parse(iso) + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

type T = (ja: string, en: string) => string;

function nextText(n: FlowNext, t: T): string {
  switch (n) {
    case "result": return t("体験が終わりました → 契約結果を入れる", "Trial finished → record the result");
    case "sheet": return t("カウンセリングシートを送る（同意もこれ1つで済みます）", "Send the counselling sheet (it also covers the consent)");
    case "consent": return t("同意のリンクを送る", "Send the consent link");
    case "mail": return t("確定メールを送る", "Send the confirmation email");
    case "remail": return t("日時を変えたので、確定メールを送り直す", "The time changed → send the confirmation email again");
    case "tell": return t("メールアドレスが無い → LINE・電話で日時と場所を伝える", "No email address → tell them the time and place by LINE or phone");
    case "wait_confirm": return t("お客さまの確認待ち（押されなければ、前日に電話）", "Waiting for the client to confirm (if not, call the day before)");
    default: return t("準備完了。当日を待つだけ", "All set. Just wait for the day");
  }
}

function action(r: TrialFlowRow, t: T): { href: string; label: string } | null {
  const trial = `/lessons/trial?q=${encodeURIComponent(r.name)}`;
  switch (r.next) {
    case "result": return { href: trial, label: t("体験レッスンを開く", "Open trial lessons") };
    case "sheet": return { href: "/send?type=sheet", label: t("シートのリンクを出す", "Get the sheet link") };
    case "consent": return { href: "/send?type=agree", label: t("同意のリンクを出す", "Get the consent link") };
    case "mail":
    case "remail": return { href: trial, label: t("確定メールの画面へ", "Go to the confirmation email") };
    default: return null;
  }
}

/** 赤くする印＝いま送るもの（次にやることと同じ。先の順番の印は灰色のまま） */
const HOT: Partial<Record<FlowNext, string[]>> = {
  sheet: ["intake", "consent"], consent: ["consent"], mail: ["mail"], remail: ["mail"], tell: ["mail"], result: ["result"],
};

/** 数字の1マス（月の帯・いちばん上の合計で同じ形） */
function Num({ label, n, tone }: { label: string; n: number; tone?: "red" | "green" | "gray" | "navy" }) {
  return (
    <span className={cn(
      "inline-flex items-baseline gap-1 border bg-white px-1.5 py-0.5 text-[11px] font-bold",
      tone === "red" ? "border-red-300 text-red-700" : tone === "green" ? "border-emerald-300 text-emerald-800"
        : tone === "gray" ? "border-gray-300 text-gray-600" : "border-[var(--portal-navy)] text-navy-900",
    )}>
      {label}<span className="text-sm tabular-nums">{n}</span>
    </span>
  );
}

function Nums({ m, t }: { m: { upcoming: number; waiting: number; signed: number; lost: number }; t: T }) {
  return (
    <>
      <Num label={t("これから", "Upcoming")} n={m.upcoming} />
      {m.waiting > 0 && <Num label={t("結果待ち", "Result needed")} n={m.waiting} tone="red" />}
      <Num label={t("成約", "Signed")} n={m.signed} tone="green" />
      <Num label={t("見送り", "Not signed")} n={m.lost} tone="gray" />
    </>
  );
}

function Step({ ok, label, note, warn }: { ok: boolean; label: string; note?: string; warn?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
        ok ? "border-emerald-300 bg-emerald-50 text-emerald-800"
          : warn ? "border-red-300 bg-red-50 text-red-700"
            : "border-gray-200 bg-white text-gray-400",
      )}
    >
      {ok && <Check size={11} strokeWidth={3} />}
      {label}{note ? `・${note}` : ""}
    </span>
  );
}

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (key: string, en: boolean) => { const m = Number(key.slice(5)); return en ? MONTH_EN[m - 1] : `${m}月`; };

export function TrialFlowBox({ rows, months, done }: { rows: TrialFlowRow[]; months: TrialFlowMonth[]; done: TrialFlowDone[] }) {
  const t = useT();
  const en = useLang() === "en";
  const ours = rows.filter((r) => r.ours).length;
  // 月ごとにまとめる（2026-12-29 尚樹「12月体験予定1月体験予定とか全部分かるように」）。体験が無い月も、数の行だけ出す
  const groups = months.map((m) => ({
    m,
    list: rows.filter((r) => flowMonthKey(r.scheduledAt) === m.key),
    finished: done.filter((d) => flowMonthKey(d.scheduledAt) === m.key),
  }));
  const all = sumFlowMonths(months);

  return (
    <section className="bg-white border border-[var(--portal-line)]">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b-2 border-[var(--portal-navy)] px-3 py-2">
        <h2 className="text-sm font-bold text-navy-900">■ {t("日程が決まった人（体験まで）", "Trial booked (up to the trial)")}</h2>
        {ours > 0 && <span className="text-xs font-bold tabular-nums text-red-600">{t(`こちらの番 ${ours}人`, `Our move ${ours}`)}</span>}
      </div>
      {/* いちばん上：全部の月の合計（2026-12-29 尚樹「トータルで何ぼか、全部の総計も分かりやすく」） */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--portal-line)] bg-gold-50 px-3 py-2">
        <span className="text-xs font-bold text-navy-900">
          {t(`${monthName(months[0]?.key ?? "", false)}からの体験 全部で`, "All trials: ")}
          <span className="mx-1 text-lg tabular-nums">{all.total}</span>{t("件", "")}
        </span>
        <Nums m={all} t={t} />
      </div>
      <p className="px-3 pt-2 text-[11px] leading-relaxed text-gray-600">
        {t(
          "HP の体験予約フォーム・電話・LINE・WhatsApp、どこから来た人も、体験を登録するとここに並びます。左から順に「目的・体の状態 → 同意 → 確定メール → お客さまの確認 → 体験 → 結果」。体験予約フォームから来た人は、目的と同意がもう入っています。",
          "Anyone with a trial registered appears here, whether they came by the website form, phone, LINE or WhatsApp. Left to right: purpose & health → consent → confirmation email → client's confirmation → trial → result. People from the website booking form already have purpose and consent filled in.",
        )}
        {t(" 月ごとに、体験の日が近い順に並びます。", " Grouped by month, soonest first.")}
      </p>
      <div className="flex flex-wrap gap-1.5 px-3 pt-2">
        {months.map((m) => (
          <a
            key={m.key} href={`#trial-${m.key}`}
            className="border border-[var(--portal-navy)] bg-white px-2 py-1 text-xs font-bold tabular-nums text-navy-900"
          >
            {monthName(m.key, en)} <span className="text-blue-700">{t(`計${m.total}件`, `${m.total} total`)}</span>
            {m.waiting > 0 && <span className="ml-1 text-red-600">{t(`結果待ち ${m.waiting}`, `${m.waiting} to record`)}</span>}
          </a>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-1.5 text-[11px] font-bold text-gray-600">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 border border-emerald-400 bg-emerald-100" />{t("済み", "Done")}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 border border-red-400 bg-red-100" />{t("いま送るもの", "Send now")}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 border border-gray-300 bg-white" />{t("まだ（順番待ち）", "Not yet")}</span>
      </p>
      <div className="space-y-3 p-3">
        {groups.map(({ m, list, finished }) => (
          <div key={m.key} id={`trial-${m.key}`} className="scroll-mt-20">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 bg-navy-900 px-2.5 py-1.5 text-white">
              <h3 className="text-sm font-bold">
                {t(`${monthName(m.key, false)}の体験`, `${monthName(m.key, true)} trials`)}
                <span className="ml-2 text-gold-500">{t("計", "")}<span className="mx-0.5 text-base tabular-nums">{m.total}</span>{t("件", " total")}</span>
              </h3>
              <Link href="/lessons/trial" className="ml-auto text-[11px] underline">{t("体験レッスンで全部見る", "See all in Trial lessons")}</Link>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border border-t-0 border-[var(--portal-line)] bg-gray-50 px-2.5 py-1.5">
              <Nums m={m} t={t} />
            </div>
            {list.length === 0 ? (
              <p className="border border-t-0 border-[var(--portal-line)] px-3 py-3 text-center text-xs text-gray-500">
                {t("この月に、これからの体験はありません。", "No upcoming trials in this month.")}
              </p>
            ) : (
        <ul className="mt-2 space-y-2">
          {list.map((r) => {
            const a = action(r, t);
            const hot = HOT[r.next] ?? [];
            return (
              <li
                key={r.id}
                className={cn(
                  "border border-[var(--portal-line)] border-l-4 px-3 py-2.5",
                  r.ours ? "border-l-red-500" : r.next === "ready" ? "border-l-emerald-500" : "border-l-[var(--portal-navy)]",
                )}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-bold tabular-nums text-navy-900">{when(r.scheduledAt, en)}</span>
                  <span className="text-xs text-gray-600">
                    {[r.place || (r.deliveryMode === "onsite" ? t("出張", "On-site") : r.deliveryMode === "online" ? t("オンライン", "Online") : ""), r.trainer].filter(Boolean).join("・")}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/master/customers/${r.customerId}`} className="text-base font-bold text-gray-900 underline decoration-gray-300 underline-offset-2">
                    {r.name}
                  </Link>
                  {r.fromForm && <span className="bg-gold-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{t("HPの体験予約フォーム", "Website booking form")}</span>}
                  {r.english && <span className="border border-gray-300 px-1.5 py-0.5 text-[10px] font-bold text-gray-600">English</span>}
                  {r.wishOnly && (
                    <span className="border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      {t("日時はお客さまの希望のまま", "Time is the client's request")}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <Step ok={r.intake} label={t("目的・体の状態", "Purpose & health")} warn={hot.includes("intake")} />
                  <Step ok={r.consent} label={t("同意", "Consent")} warn={hot.includes("consent")} />
                  <Step
                    ok={r.mail === "sent"} warn={hot.includes("mail")}
                    label={t("確定メール", "Confirmation email")}
                    note={r.mail === "sent" && r.mailAt ? md(r.mailAt) : r.mail === "resend" ? t("送り直し", "resend") : !r.hasEmail ? t("アドレスなし", "no address") : undefined}
                  />
                  <Step ok={r.confirmed} label={t("お客さまの確認", "Client confirmed")} />
                  <Step ok={r.past} label={t("体験", "Trial")} />
                  <Step ok={false} label={t("結果（成約・見送り）", "Result")} warn={hot.includes("result")} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p className={cn("text-xs font-bold", r.ours ? "text-red-600" : r.next === "ready" ? "text-emerald-700" : "text-blue-700")}>
                    {r.ours ? "▶ " : ""}{nextText(r.next, t)}
                  </p>
                  {a && (
                    <Link href={a.href} className="ml-auto border border-[var(--portal-navy)] bg-navy-900 px-2.5 py-1.5 text-xs font-bold text-white">
                      {a.label} →
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
            )}
            {/* 結果が出た体験（成約・見送り）。たたんで出す（2026-12-29 尚樹「お客様の確認の後の成約とかも分かるように」） */}
            {finished.length > 0 && (
              <details className="mt-2 border border-[var(--portal-line)] bg-white">
                <summary className="cursor-pointer select-none px-3 py-2 text-xs font-bold text-navy-900">
                  {t(`結果が出た体験を見る（${finished.length}件：成約 ${m.signed}・見送り ${m.lost}）`, `Finished trials (${finished.length}: signed ${m.signed}, not signed ${m.lost})`)}
                </summary>
                <ul className="divide-y divide-[var(--portal-line)] border-t border-[var(--portal-line)]">
                  {finished.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2">
                      <span className={cn(
                        "border px-1.5 py-0.5 text-[11px] font-bold",
                        d.signed ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300 bg-gray-100 text-gray-600",
                      )}>
                        {d.signed ? t("成約", "Signed") : t("見送り", "Not signed")}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-gray-700">{when(d.scheduledAt, en)}</span>
                      <Link href={`/master/customers/${d.customerId}`} className="text-sm font-bold text-gray-900 underline decoration-gray-300 underline-offset-2">{d.name}</Link>
                      <span className="text-[11px] text-gray-500">{[d.place, d.trainer].filter(Boolean).join("・")}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
