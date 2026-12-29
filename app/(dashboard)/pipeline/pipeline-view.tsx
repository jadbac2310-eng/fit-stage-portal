"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus, RefreshCw } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { useLang, useT } from "@/components/i18n/lang-provider";
import { weekdayLabel, type Lang, type T } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import {
  APPLICANT_MANUAL_SOURCES, APPLICANT_STATUSES, LEAD_MANUAL_SOURCES, LEAD_STATUSES, repliesTracked, sourceLabel, sourceTone, statusLabel,
  type PipelineEntry, type PipelineKind,
} from "@/lib/pipeline-types";
import { nextStep, nextStepRank, stageIndex, type NextStep } from "@/lib/pipeline-logic";
import type { WaChatLine } from "@/lib/whatsapp-logic";
import {
  addApplicantAction, refreshPipelineAction, setContactedAction, setHiddenAction, setInterviewAction, setMemoAction, setOwnerAction, setStatusAction,
} from "./actions";
import { TrialFromLead, type TrialOptions } from "./trial-from-lead";
import { TrialFlowBox } from "./trial-flow-box";
import type { TrialFlowData } from "@/lib/trial-flow-load";

/**
 * 応募者・新規のお客さまの画面。
 * スマホは1人1枚のカード、パソコンは表の形（同じ部品を幅で並べ替えるだけ）。
 * 並べる中身はサーバー（page.tsx）で決めてある。外した行は管理者が「外した行も見る」のときだけ来る。
 */

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function jstParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}
const p2 = (n: number) => String(n).padStart(2, "0");

/** 日本時間の「12/21(月)」「12/21(月) 10:00」 */
function jst(iso: string | undefined, lang: Lang, withTime = false): string {
  if (!iso) return "";
  const x = jstParts(iso);
  const wd = weekdayLabel(lang, x.wd);
  const day = lang === "en" ? `${MONTH_EN[x.mo]} ${x.d} (${wd})` : `${x.mo + 1}/${x.d}(${wd})`;
  return withTime ? `${day} ${p2(x.h)}:${p2(x.mi)}` : day;
}

/** 入力欄の値（日本時間の 2026-12-21T10:00） */
function toLocalInput(iso: string | undefined): string {
  if (!iso) return "";
  const x = jstParts(iso);
  return `${x.y}-${p2(x.mo + 1)}-${p2(x.d)}T${p2(x.h)}:${p2(x.mi)}`;
}

const badge = "inline-block border font-bold whitespace-nowrap text-[10px] px-1 leading-4";

function statusTone(kind: PipelineKind, s: string): string {
  if (s === "declined") return "bg-gray-100 text-gray-500 border-gray-300";
  if (s === "closed") return "bg-gray-100 text-gray-700 border-gray-400";
  if (s === "hired" || s === "joined") return "bg-emerald-600 text-white border-emerald-600";
  if (s === "new") return "bg-red-50 text-red-700 border-red-300";
  if ((kind === "applicant" && s === "scheduled") || (kind === "lead" && s === "trial")) return "bg-gold-50 text-gold-600 border-gold-500";
  if (s === "interviewed") return "bg-navy-900 text-white border-navy-900";
  return "bg-blue-50 text-blue-800 border-blue-300";
}

const TERMINAL: Record<PipelineKind, string[]> = { applicant: ["hired", "declined"], lead: ["joined", "closed", "declined"] };

type Filter = "all" | "ours" | "todo" | "nodate" | "closed";

/** 次にやること（ラベル） */
function nextLabel(s: NextStep, lang: Lang, t: T, kind: PipelineKind): string {
  switch (s.code) {
    case "contact":   return kind === "applicant" ? t("こちらから連絡する", "Contact them") : t("こちらから返信する", "Reply to them");
    case "reply":     return t("返事が来ています → 返す", "They replied → answer");
    case "set_date":  return t("面談の日程を出す", "Offer an interview time");
    case "wait":      return s.days !== undefined ? t(`相手の返事待ち（送って${s.days}日）`, `Waiting for them (${s.days}d since we wrote)`) : t("相手の返事待ち", "Waiting for them");
    case "interview": return t(`面談 ${jst(s.at, lang, true)}`, `Interview ${jst(s.at, lang, true)}`);
    case "decide":    return t("面談済み → 採用か見送りを決める", "Interviewed → decide");
    case "trial":     return t("体験の予約あり", "Trial booked");
    default:          return t("完了", "Closed");
  }
}

function nextTone(s: NextStep): string {
  if (s.ours) return "bg-red-600 text-white border-red-600";
  if (s.code === "interview" || s.code === "trial") return "bg-gold-50 text-gold-600 border-gold-500";
  if (s.code === "done") return "bg-gray-100 text-gray-500 border-gray-300";
  return "bg-white text-gray-600 border-gray-300";
}

/** 進み具合の目盛り（●●●○○） */
function Steps({ kind, status }: { kind: PipelineKind; status: string }) {
  const { index, total } = stageIndex(kind, status);
  return (
    <span className="inline-flex items-center gap-0.5 align-middle" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 w-3",
            index < 0 ? "bg-gray-300" : i <= index ? (index === total - 1 ? "bg-emerald-600" : "bg-navy-900") : "bg-gray-200",
          )}
        />
      ))}
    </span>
  );
}

function matches(e: PipelineEntry, f: Filter, now: number): boolean {
  const closed = TERMINAL[e.kind].includes(e.status);
  if (f === "ours") return nextStep(e, now).ours;
  if (f === "closed") return closed;
  if (f === "todo") return !closed && !e.contacted;
  if (f === "nodate") return !closed && e.contacted && !e.interviewAt && e.status !== "interviewed";
  return true;
}

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => {
    setError("");
    start(async () => {
      const r = await fn();
      if (!r.ok) { setError(r.error); return; }
      after?.();
      router.refresh();
    });
  };
  return { pending, error, run };
}

export function PipelineView({
  isAdmin, canEdit, entries, kind, showHidden, tableMissing, mailProblem, failed, now, chats = {}, waSetup,
  staff = [], interviewEvents = {}, currentMemberId, trialOptions, trialFlow, people = {}, ownerOptions = [],
}: {
  /** 「顧客と体験を登録」で選ぶ担当者と店舗（新規のお客さまだけ。2026-12-21） */
  trialOptions?: TrialOptions;
  /** 担当の名前（members.id → 名前） */
  people?: Record<string, string>;
  /** 担当に選べる人（管理者と受付の担当） */
  ownerOptions?: Staff[];
  /** 日程が決まった人の「体験までの流れ」（新規のお客さまだけ） */
  trialFlow?: TrialFlowData;
  /** 面談の予定に入れる人を選ぶための担当者の一覧（トレーナー応募だけ） */
  staff?: Staff[];
  /** この画面で作った面談の予定の持ち主と参加者（応募者の id ごと） */
  interviewEvents?: Record<string, { ownerId: string; participantIds: string[] }>;
  currentMemberId?: string;
  isAdmin: boolean;
  /** 直せる人か（管理者・サム・野口）。ほかのスタッフは見るだけ（lib/pipeline-access.ts） */
  canEdit: boolean;
  entries: PipelineEntry[];
  /** トレーナー応募（applicant）か、新規のお客さま（lead）か。2026-12-17 に画面を分けた */
  kind: PipelineKind;
  showHidden: boolean;
  tableMissing: boolean;
  /** Gmail を読めなかった理由（管理者だけ。スタッフは "hidden"） */
  mailProblem?: string;
  failed: boolean;
  /** サーバーで描いた時刻（「送って○日」をサーバーと画面で同じにするため） */
  now: number;
  /** WhatsApp の人のやりとり（行の id → 古い順） */
  chats?: Record<string, WaChatLine[]>;
  /** 管理者だけ：WhatsApp をつなぐための URL と、最後に届いた時刻 */
  waSetup?: { url?: string; lastAt?: string; tableMissing: boolean; lastHit?: { at: string; summary: string } };
}) {
  const t = useT();
  const lang = useLang();
  const tab = kind;
  const [filter, setFilter] = useState<Filter>("all");
  const [stage, setStage] = useState<string | null>(null);
  /** 担当で絞る（"" ＝全員。見込みの担当も数える） */
  const [owner, setOwner] = useState("");
  const ownerOf = (e: PipelineEntry) => e.ownerId ?? e.ownerGuessId ?? "";
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const refresh = useAction();

  const ofTab = useMemo(() => entries.filter((e) => e.kind === tab), [entries, tab]);
  // 体験を登録した人は、上の「日程が決まった人」の箱に出るので、下の一覧の「すべて」からは外す（「体験予約済み」を押せば出る。2026-12-29）
  const inUpper = (e: PipelineEntry) => tab === "lead" && !!trialFlow && e.status === "trial";
  const shown = ofTab
    .filter((e) => matches(e, filter, now) && (stage === null || e.status === stage))
    .filter((e) => !(stage === null && filter === "all" && inUpper(e)))
    .filter((e) => !owner || ownerOf(e) === owner)
    .map((e) => ({ e, s: nextStep(e, now) }))
    .sort((a, b) => {
      const r = nextStepRank(a.s) - nextStepRank(b.s);
      if (r) return r;
      if (a.s.at && b.s.at) return Date.parse(a.s.at) - Date.parse(b.s.at);
      // こちらの番の人は、最後に届いたのが新しい順（2026-12-21 尚樹「新しい返せてないもん順に上から返したい」）
      if (a.s.ours) return (b.e.lastInAt ?? b.e.firstAt ?? "").localeCompare(a.e.lastInAt ?? a.e.firstAt ?? "");
      return (b.e.firstAt ?? "").localeCompare(a.e.firstAt ?? "");
    });
  const stageOrder = (tab === "applicant" ? APPLICANT_STATUSES : LEAD_STATUSES) as readonly string[];
  const active = ofTab.filter((e) => !e.hidden);

  const filters: { key: Filter; label: string }[] = tab === "applicant"
    ? [
      { key: "all", label: t("すべて", "All") },
      { key: "ours", label: t("こちらの番", "Our move") },
      { key: "todo", label: t("未連絡", "Not contacted") },
      { key: "nodate", label: t("日程未定", "No interview date") },
      { key: "closed", label: t("採用・見送り", "Hired / closed") },
    ]
    : [
      { key: "all", label: t("すべて", "All") },
      { key: "ours", label: t("こちらの番", "Our move") },
      { key: "todo", label: t("未返信", "Not replied") },
      { key: "closed", label: t("入会・完了・見送り", "Joined / closed") },
    ];

  const base = tab === "applicant" ? "/recruits" : "/leads";
  const hiddenHref = `${base}${showHidden ? "" : "?hidden=1"}`;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto pb-10 space-y-3">
      <PageTitle
        title={tab === "applicant" ? t("トレーナー応募", "Trainer applicants") : t("新規のお客さま", "New clients")}
        sub={tab === "applicant"
          ? t("トレーナーに応募してきた人。連絡・面談の日程・採用までを、開くたびに Gmail・スケジュールから自動で更新します",
            "People who applied to be trainers. Contact, interview dates and hiring are updated from Gmail and the schedule each time you open this page")
          : t("問い合わせから体験までを、ここ1か所で。上＝日程が決まった人（体験まで）、下＝まだ日程が決まっていない人（問い合わせ）",
            "From first contact to the trial, in one place. Top: trial booked. Bottom: still talking (no date yet)")}
        right={
          <button
            type="button" disabled={refresh.pending || tableMissing}
            onClick={() => refresh.run(() => refreshPipelineAction())}
            className="inline-flex items-center gap-1.5 border border-[var(--portal-navy)] bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
          >
            <RefreshCw size={14} className={refresh.pending ? "animate-spin" : undefined} />
            {refresh.pending ? t("更新中…", "Updating…") : t("更新", "Refresh")}
          </button>
        }
      />
      {refresh.error && <p className="text-xs text-red-600">{refresh.error}</p>}

      {tableMissing ? (
        <p className="border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-900">
          {t(
            "まだ使えません。データベースの準備（SQL：20261217000002_pipeline_entries.sql）が済むと出ます。",
            "Not available yet. It appears once the database is set up (SQL 20261217000002_pipeline_entries.sql).",
          )}
        </p>
      ) : (
        <>
          {(mailProblem || failed) && (
            <p className="border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {failed
                ? t("いま自動の更新ができませんでした。一覧は前に取り込んだときのままです。少し待って「更新」を押してください。",
                  "Could not update automatically just now. The list is from the last update. Wait a moment and press Refresh.")
                : mailProblem === "hidden"
                  ? t("いま Gmail を読めないので、メールの分は少し古いかもしれません。", "Gmail can't be read right now, so email-based info may be slightly old.")
                  : t(`Gmail を読めませんでした（${mailProblem}）。メールの受信箱の画面に理由が出ます。メールの分は前のままです。`,
                    `Could not read Gmail (${mailProblem}). See the Mail inbox page for the reason. Email-based info is from the last update.`)}
            </p>
          )}


          <p className="border border-[var(--portal-line)] bg-gold-50 px-3 py-2 text-xs text-gray-800 leading-relaxed">
            {tab === "applicant"
              ? t(
                "HP の応募フォームと、info@ に直接届いた応募メールが自動で入ります。こちらから Gmail で返信すると「連絡済み」、スケジュールに「面談」と名前の入った予定を入れると面談の日時が自動で入ります。Instagram などで来た人は「手で足す」から。",
                "Applications from the website form and emails sent directly to info@ are added automatically. Replying from Gmail marks them \"Contacted\"; a schedule entry with \"面談\" and their name fills in the interview time. Add Instagram etc. applicants by hand.",
              )
              : t(
                "公式LINE・メール・HP のお問い合わせで話している、まだ顧客でない人です。名前の上の色の札が、どこでやりとりしているか（緑＝店舗の公式LINE、濃い緑＝出張の公式LINE、青緑＝WhatsApp、紺＝FIT STAGE のメール、金＝HPのお問い合わせ）。返信はそれぞれのアプリから。メールはこちらから返すと自動で「返信済み」、LINE・WhatsApp などは返したら「返信済み」を押してください。WhatsApp・Instagram・Threads は自動で入らないので「手で足す」から。",
                "People talking to us on LINE, email or the contact form who are not clients yet. The colored tag above each name shows where you're talking (green = studio LINE, dark green = on-site LINE, teal = WhatsApp, navy = FIT STAGE email, gold = website contact form). Reply in each app. Email replies mark them \"Replied\" automatically; on LINE, WhatsApp etc., press \"Replied\" after you answer. WhatsApp, Instagram and Threads are not imported, so add them by hand.",
              )}
          </p>

          {waSetup && <WhatsappSetup s={waSetup} lang={lang} t={t} />}

          {tab === "lead" && trialFlow && <TrialFlowBox rows={trialFlow.rows} months={trialFlow.months} done={trialFlow.done} />}
          {tab === "lead" && trialFlow && (
            <h2 className="border-b-2 border-[var(--portal-navy)] pb-1 pt-2 text-sm font-bold text-navy-900">
              ■ {t("まだ日程が決まっていない人（問い合わせ）", "No date yet (enquiries)")}
            </h2>
          )}

          <div className="bg-white border border-[var(--portal-line)] px-3 py-2">
            <p className="text-[11px] font-bold text-gray-600 mb-1.5">{t("いまどこまで進んでいるか（押すと、その人だけ出ます）", "Where everyone is (tap to show only them)")}</p>
            <div className="flex flex-wrap items-center gap-1">
              {stageOrder.map((st, i) => {
                const n = active.filter((e) => e.status === st).length;
                const on = stage === st;
                return (
                  <span key={st} className="inline-flex items-center gap-1">
                    {i > 0 && st !== "declined" && st !== "closed" && <span className="text-gray-300 text-xs">→</span>}
                    {(st === "closed" || (st === "declined" && !stageOrder.includes("closed"))) && <span className="mx-1 h-4 w-px bg-gray-300" />}
                    <button
                      type="button" onClick={() => setStage(on ? null : st)}
                      className={cn(
                        "border px-2 py-1 text-xs font-bold tabular-nums",
                        on ? "bg-navy-900 text-white border-navy-900" : n ? statusTone(tab, st) : "bg-white text-gray-400 border-gray-200",
                      )}
                    >
                      {statusLabel(tab, st, lang === "en")} {n}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((f) => {
              const n = ofTab.filter((e) => matches(e, f.key, now) && !(f.key === "all" && inUpper(e))).length;
              return (
                <button
                  key={f.key} type="button" onClick={() => setFilter(f.key)}
                  className={cn(
                    "border px-2.5 py-1 text-xs font-bold",
                    filter === f.key ? "bg-navy-900 text-white border-navy-900" : "bg-white text-blue-700 border-[var(--portal-line)] hover:bg-blue-50",
                  )}
                >
                  {f.label} <span className="tabular-nums opacity-80">{n}</span>
                </button>
              );
            })}
            {(() => {
              const ids = [...new Set(ofTab.map(ownerOf).filter(Boolean))];
              if (ids.length === 0) return null;
              return (
                <label className="inline-flex items-center gap-1 text-xs font-bold text-gray-700">
                  {t("担当", "Owner")}
                  <select value={owner} onChange={(ev) => setOwner(ev.target.value)} className="border border-[var(--portal-line)] bg-white px-1.5 py-1 text-xs font-bold">
                    <option value="">{t("全員", "Everyone")}</option>
                    {currentMemberId && ids.includes(currentMemberId) && <option value={currentMemberId}>{t("自分", "Me")}</option>}
                    {ids.filter((id) => id !== currentMemberId).map((id) => <option key={id} value={id}>{people[id] ?? "?"}</option>)}
                  </select>
                </label>
              );
            })()}
            <span className="ml-auto flex items-center gap-2">
              {isAdmin && (
                <Link href={hiddenHref} className="text-[11px] text-gray-500 underline">
                  {showHidden ? t("外した行を隠す", "Hide removed rows") : t("外した行も見る", "Show removed rows")}
                </Link>
              )}
              {canEdit && (
                <button
                  type="button" onClick={() => setAdding((v) => !v)}
                  className="inline-flex items-center gap-1 border border-[var(--portal-navy)] bg-navy-900 px-2.5 py-1.5 text-xs font-bold text-white"
                >
                  <Plus size={13} /> {t("手で足す", "Add by hand")}
                </button>
              )}
            </span>
          </div>

          {adding && canEdit && <AddApplicant kind={tab} t={t} lang={lang} onDone={() => setAdding(false)} />}

          {shown.length === 0 ? (
            <p className="text-sm text-gray-500 bg-white border border-[var(--portal-line)] px-4 py-6 text-center">
              {t("ここに出る人はいません。", "No one to show here.")}
            </p>
          ) : (
            // スマホは1人ずつ別の箱（間をあけ、左に色の線）。パソコンは今までどおり表（2026-12-24 尚樹「区切りの線が分かりづらい」）
            <div className="md:bg-white md:border md:border-[var(--portal-line)]">
              <HeaderRow kind={tab} t={t} />
              <ul className="space-y-3 md:space-y-0 md:divide-y md:divide-[var(--portal-line)]">
                {shown.map(({ e, s }) => (
                  <Row
                    key={e.id} e={e} step={s} isAdmin={isAdmin} canEdit={canEdit} lang={lang} t={t} chat={chats[e.id]}
                    staff={staff} ev={interviewEvents[e.id]} currentMemberId={currentMemberId} trialOptions={trialOptions}
                    people={people} ownerOptions={ownerOptions}
                    open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)}
                  />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const COLS: Record<PipelineKind, string> = {
  applicant: "md:grid md:grid-cols-[5.5rem_minmax(0,1.3fr)_minmax(0,1.2fr)_5.5rem_8rem_6rem_7rem_1.25rem] md:gap-2 md:items-start",
  lead: "md:grid md:grid-cols-[5.5rem_minmax(0,1.1fr)_minmax(0,1.6fr)_5.5rem_7rem_7rem_1.25rem] md:gap-2 md:items-start",
};

function HeaderRow({ kind, t }: { kind: PipelineKind; t: T }) {
  const cells = kind === "applicant"
    ? [t("届いた日", "Received"), t("名前・経路", "Name / via"), t("地域・希望エリア", "Area"), t("連絡", "Contact"), t("日程", "Interview"), t("状況", "Status"), t("最後のやりとり", "Last contact"), ""]
    : [t("最初の連絡", "First contact"), t("名前・経路", "Name / via"), t("内容", "Message"), t("返信", "Reply"), t("状況", "Status"), t("最後のやりとり", "Last contact"), ""];
  return (
    <div className={cn("hidden px-3 py-2 border-b border-[var(--portal-line)] bg-gray-50 text-[11px] font-bold text-gray-600", COLS[kind])}>
      {cells.map((c, i) => <span key={i}>{c}</span>)}
    </div>
  );
}

/** 公式LINEから来た人か。LINE はこちらの返信が記録されないので、メッセージの文は一覧に出さない（2026-12-17 尚樹「向こうから来たやつしか見られへんから分かりにくい」） */
function isLineLead(e: PipelineEntry): boolean {
  return e.source === "line_store" || e.source === "line_onsite";
}

/** スマホだけに出す小さな見出し */
function L({ children }: { children: React.ReactNode }) {
  return <span className="md:hidden text-[10px] text-gray-500 mr-1">{children}</span>;
}

function LastContact({ e, lang, t }: { e: PipelineEntry; lang: Lang; t: T }) {
  const inMs = e.lastInAt ? new Date(e.lastInAt).getTime() : 0;
  const outMs = e.lastOutAt ? new Date(e.lastOutAt).getTime() : 0;
  if (!inMs && !outMs) return <span className="text-gray-400">—</span>;
  const theirs = inMs >= outMs;
  if (isLineLead(e)) {
    // LINE はこちらの返信が残らないので「相手から／こちらから」と比べない。届いた日時だけ
    return inMs ? (
      <span className="text-xs text-gray-700">
        {t("最後に届いた ", "Last received ")}<span className="tabular-nums">{jst(e.lastInAt, lang)}</span>
        {outMs > 0 && inMs > outMs && <span className={cn(badge, "ml-1 bg-red-50 text-red-700 border-red-300")}>{t("返事あり", "New reply")}</span>}
      </span>
    ) : <span className="text-gray-400">—</span>;
  }
  return (
    <span className="text-xs text-gray-700">
      {theirs ? t("相手から ", "From them ") : t("こちらから ", "From us ")}
      <span className="tabular-nums">{jst(theirs ? e.lastInAt : e.lastOutAt, lang)}</span>
      {theirs && outMs > 0 && <span className={cn(badge, "ml-1 bg-red-50 text-red-700 border-red-300")}>{t("返事あり", "New reply")}</span>}
    </span>
  );
}

function Row({ e, step, isAdmin, canEdit, lang, t, open, onToggle, chat, staff, ev, currentMemberId, trialOptions, people = {}, ownerOptions = [] }: {
  people?: Record<string, string>; ownerOptions?: Staff[];
  e: PipelineEntry; step: NextStep; isAdmin: boolean; canEdit: boolean; lang: Lang; t: T; open: boolean; onToggle: () => void; chat?: WaChatLine[];
  staff?: Staff[]; ev?: { ownerId: string; participantIds: string[] }; currentMemberId?: string; trialOptions?: TrialOptions;
}) {
  const en = lang === "en";
  const applicant = e.kind === "applicant";
  const closed = TERMINAL[e.kind].includes(e.status);
  const contactText = applicant
    ? (e.contacted ? t("連絡済み", "Contacted") : t("未連絡", "Not yet"))
    : (e.contacted ? t("返信済み", "Replied") : t("未返信", "Not yet"));
  return (
    <li className={cn(
      "bg-white border border-gray-300 border-l-4 md:border-0 md:border-l-0",
      closed ? "border-l-gray-300" : step.ours ? "border-l-red-500" : "border-l-navy-800",
      e.hidden && "opacity-60",
    )}>
      <button type="button" onClick={onToggle} aria-expanded={open} className={cn("w-full text-left px-3 py-3 hover:bg-gray-50 transition", COLS[e.kind], open && "bg-gray-50")}>
        <div className="hidden md:block text-xs tabular-nums text-gray-700">{jst(e.firstAt, lang)}</div>
        <div className="min-w-0">
          <span className={cn("inline-block border font-bold whitespace-nowrap text-xs px-2 py-0.5 mb-1", sourceTone(e.source))}>{sourceLabel(e.source, en)}</span>
          {/* 担当（2026-12-29 尚樹「担当誰とかってパッと見れるように」）。分かっている人は紺、見込みは点線 */}
          {e.ownerId && people[e.ownerId] ? (
            <span className="ml-1 inline-block border border-[var(--portal-navy)] bg-white px-2 py-0.5 text-xs font-bold text-navy-900 whitespace-nowrap">
              {t("担当 ", "Owner: ")}{people[e.ownerId]}
            </span>
          ) : e.ownerGuessId && people[e.ownerGuessId] ? (
            <span className="ml-1 inline-block border border-dashed border-gray-400 bg-white px-2 py-0.5 text-xs font-bold text-gray-500 whitespace-nowrap">
              {t("担当（見込み）", "Owner (likely): ")}{people[e.ownerGuessId]}
            </span>
          ) : null}
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-gray-900 text-sm break-words min-w-0">{e.name || t("（名前なし）", "(no name)")}</span>
            <span className={cn(badge, "md:hidden ml-auto", statusTone(e.kind, e.status))}>{statusLabel(e.kind, e.status, en)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            {e.hidden && <span className={cn(badge, "bg-gray-100 text-gray-500 border-gray-300")}>{t("一覧から外した", "Removed")}</span>}
            <span className="md:hidden text-[11px] text-gray-500 tabular-nums">{t("届いた日 ", "Received ")}{jst(e.firstAt, lang)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {/* 新規のお客さまは、返信がポータルからはできないので「▶ こちらから返信する」の赤い札は出さない（2026-12-18 尚樹）。未返信は「返信」の欄で分かる */}
            {(applicant || !step.ours) && (
              <span className={cn("inline-block border font-bold text-[11px] px-1.5 leading-5", nextTone(step))}>
                {step.ours ? "▶ " : ""}{nextLabel(step, lang, t, e.kind)}
              </span>
            )}
            <span className="md:hidden"><Steps kind={e.kind} status={e.status} /></span>
          </div>
        </div>
        <div className="mt-1 md:mt-0 text-xs text-gray-700 break-words min-w-0">
          {applicant ? (
            <>
              {e.area && <><L>{t("地域", "Area")}</L>{e.area}</>}
              {e.detail && <span className="block text-gray-500 line-clamp-2">{e.detail}</span>}
            </>
          ) : (
            isLineLead(e)
              ? <span className="text-gray-600">{t(`${e.source === "line_onsite" ? "出張" : "店舗"}の公式LINEでやりとり中（中身は公式LINEのアプリで）`, `Talking on the ${e.source === "line_onsite" ? "on-site" : "studio"} LINE (see the LINE app)`)}</span>
              : <span className="line-clamp-2">{e.detail || <span className="text-gray-400">—</span>}</span>
          )}
          {e.memo && <span className="block mt-0.5 text-[11px] text-blue-800 line-clamp-2">{t("メモ：", "Memo: ")}{e.memo}</span>}
        </div>
        <div className="mt-1 md:mt-0 flex flex-wrap items-center gap-x-3 gap-y-1 md:block">
          <span className="text-xs">
            <L>{applicant ? t("連絡", "Contact") : t("返信", "Reply")}</L>
            <span className={cn(badge, e.contacted ? "bg-emerald-50 text-emerald-800 border-emerald-300" : "bg-red-50 text-red-700 border-red-300")}>{contactText}</span>
          </span>
          {applicant && (
            <span className="md:hidden text-xs">
              <L>{t("日程", "Interview")}</L>
              {e.interviewAt ? <span className="tabular-nums">{jst(e.interviewAt, lang, true)}</span> : <span className="text-gray-400">{closed ? "—" : t("未定", "Not set")}</span>}
            </span>
          )}
          <span className="md:hidden text-xs"><LastContact e={e} lang={lang} t={t} /></span>
        </div>
        {applicant && (
          <div className="hidden md:block text-xs tabular-nums">
            {e.interviewAt ? jst(e.interviewAt, lang, true) : <span className="text-gray-400">{closed ? "—" : t("未定", "Not set")}</span>}
          </div>
        )}
        <div className="hidden md:block">
          <span className={cn(badge, statusTone(e.kind, e.status))}>{statusLabel(e.kind, e.status, en)}</span>
          <span className="block mt-1"><Steps kind={e.kind} status={e.status} /></span>
        </div>
        <div className="hidden md:block"><LastContact e={e} lang={lang} t={t} /></div>
        <ChevronDown size={16} className={cn("hidden md:block text-gray-400 mt-0.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && <Editor names={people} ownerOptions={ownerOptions} e={e} isAdmin={isAdmin} canEdit={canEdit} lang={lang} t={t} chat={chat} staff={staff} ev={ev} currentMemberId={currentMemberId} trialOptions={trialOptions} />}
    </li>
  );
}

/** 管理者だけ：WhatsApp（360dialog）をつなぐ手順と、受け口の URL のコピー（2026-12-18） */
function WhatsappSetup({ s, lang, t }: { s: { url?: string; lastAt?: string; tableMissing: boolean; lastHit?: { at: string; summary: string } }; lang: Lang; t: T }) {
  const [copied, setCopied] = useState(false);
  const connected = !!s.lastAt;
  const copy = async () => {
    if (!s.url) return;
    try { await navigator.clipboard.writeText(s.url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* コピーできない端末 */ }
  };
  return (
    <details className="border border-[var(--portal-line)] bg-white" open={!connected}>
      <summary className="cursor-pointer select-none px-3 py-2 text-xs font-bold text-gray-800 flex items-center gap-2">
        <span className={cn("inline-block border font-bold text-[11px] px-1.5", "bg-[#128C7E] text-white border-[#128C7E]")}>WhatsApp</span>
        {connected
          ? t(`つながっています（最後に届いた ${jst(s.lastAt, lang, true)}）`, `Connected (last message ${jst(s.lastAt, lang, true)})`)
          : t("WhatsApp をつなぐ（管理者だけに出ています）", "Connect WhatsApp (admins only)")}
      </summary>
      <div className="px-3 pb-3 text-xs text-gray-700 space-y-2 leading-relaxed">
        <p className={s.lastHit ? "text-gray-800" : "text-amber-700"}>
          {s.lastHit
            ? t(`最後に受け口に届いた：${jst(s.lastHit.at, lang, true)}（${s.lastHit.summary}）`, `Last call to the webhook: ${jst(s.lastHit.at, lang, true)} (${s.lastHit.summary})`)
            : t("受け口には、まだ一度も届いていません（2026-12-18 から数えています）。業者の画面に下の URL が保存されているか、受け取る種類が選ばれているかを確かめてください。", "Nothing has reached the webhook yet (counted since 2026-12-18). Check that the URL below is saved in the provider's settings and the event types are selected.")}
        </p>
        {s.tableMissing && <p className="text-red-700">{t("まだ WhatsApp を残す表がありません。先に表を作ってください。", "The WhatsApp table does not exist yet.")}</p>}
        <ol className="list-decimal pl-5 space-y-1">
          <li>{t("WhatsApp の業者の画面で Webhook の設定を開く（YCloud は「Developers」→「Webhook」→「Add Endpoints」、360dialog は番号の「API Settings」→ Webhook）。", 'Open the webhook settings at your WhatsApp provider (YCloud: Developers → Webhook → Add Endpoints; 360dialog: the number\'s API Settings).')}</li>
          <li>{t("下の URL をそのまま貼って保存する（YCloud は受け取る種類で、届いたメッセージ・アプリから送ったメッセージ・過去のやりとりを選ぶ）。", 'Paste the URL below and save (on YCloud, pick inbound messages, messages sent from the app, and history).')}</li>
          <li>{t("つないでから24時間以内に保存すると、過去6か月のやりとりも自動で入る。", "Saving within 24 hours of connecting also imports the past 6 months.")}</li>
        </ol>
        {s.url ? (
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate border border-[var(--portal-line)] bg-gray-50 px-2 py-1 text-[11px]">{s.url.replace(/key=.*/, "key=••••••••")}</code>
            <button type="button" onClick={copy} className="shrink-0 border border-[var(--portal-navy)] bg-navy-900 px-2.5 py-1 text-xs font-bold text-white">
              {copied ? t("コピーしました", "Copied") : t("URL をコピー", "Copy URL")}
            </button>
          </div>
        ) : (
          <p className="text-red-700">{t("合言葉を作れません（Vercel に CRON_SECRET がありません）。", "Cannot make the key (CRON_SECRET is missing).")}</p>
        )}
        <p className="text-[11px] text-gray-500">{t("URL の最後は合言葉なので、ほかの人に送らないでください。", "The end of the URL is a secret key — don't share it.")}</p>
      </div>
    </details>
  );
}

/** WhatsApp のやりとり（お客さま＝左の灰色、こちら＝右の紺）。返信はアプリから */
function Chat({ lines, lang, t }: { lines: WaChatLine[]; lang: Lang; t: T }) {
  return (
    <div className="border border-[var(--portal-line)] bg-white">
      <p className="px-2 py-1 border-b border-[var(--portal-line)] text-[11px] font-bold text-gray-600">
        {t("WhatsApp のやりとり（新しいものが下・返信は WhatsApp Business アプリから）", "WhatsApp conversation (newest at the bottom; reply in the WhatsApp Business app)")}
      </p>
      <ul className="max-h-80 overflow-y-auto p-2 space-y-1.5">
        {lines.map((m, i) => (
          <li key={i} className={cn("flex", m.dir === "out" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] px-2 py-1 text-xs whitespace-pre-wrap break-words", m.dir === "out" ? "bg-navy-900 text-white" : "bg-gray-100 text-gray-900")}>
              {m.text}
              <span className={cn("block text-[10px] tabular-nums mt-0.5", m.dir === "out" ? "text-white/70" : "text-gray-500")}>
                {m.dir === "out" ? t("こちら ", "Us ") : ""}{jst(m.at, lang, true)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Staff = { id: string; name: string };

function Editor({ e, isAdmin, canEdit, lang, t, chat, staff = [], ev, currentMemberId, trialOptions, names = {}, ownerOptions = [] }: {
  names?: Record<string, string>; ownerOptions?: Staff[];
  e: PipelineEntry; isAdmin: boolean; canEdit: boolean; lang: Lang; t: T; chat?: WaChatLine[];
  staff?: Staff[]; ev?: { ownerId: string; participantIds: string[] }; currentMemberId?: string;
  trialOptions?: TrialOptions;
}) {
  const en = lang === "en";
  const applicant = e.kind === "applicant";
  const act = useAction();
  const [interview, setInterview] = useState(toLocalInput(e.interviewAt));
  // 面談をスケジュールにも入れる（2026-12-18〜）。前にこの画面で入れた予定があれば、その参加者から始める
  const [toSchedule, setToSchedule] = useState(true);
  const [people, setPeople] = useState<string[]>(() =>
    ev ? Array.from(new Set([ev.ownerId, ...ev.participantIds])) : (currentMemberId ? [currentMemberId] : []));
  const togglePerson = (id: string) => setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const [memo, setMemo] = useState(e.memo ?? "");
  const statuses = applicant ? APPLICANT_STATUSES : LEAD_STATUSES;
  const isLine = isLineLead(e);

  const field = "border border-[var(--portal-line)] bg-white px-2 py-1.5 text-sm";
  const small = "border px-2.5 py-1.5 text-xs font-bold disabled:opacity-50";

  return (
    <div className="px-3 pb-4 pt-2 bg-gray-50 space-y-3 text-sm">
      {(e.email || e.phone) && (
        <p className="text-xs text-gray-700 flex flex-wrap gap-x-4 gap-y-1">
          {e.email && <a className="underline break-all" href={`mailto:${e.email}`}>{e.email}</a>}
          {e.phone && <a className="underline" href={`tel:${e.phone.replace(/[^\d+]/g, "")}`}>{e.phone}</a>}
        </p>
      )}
      {chat && chat.length > 0 && <Chat lines={chat} lang={lang} t={t} />}
      {!(chat && chat.length > 0) && e.detail && (isLine ? (
        <details className="text-xs text-gray-600">
          <summary className="cursor-pointer select-none text-gray-500">{t("最初に届いたメッセージを見る（こちらの返信はここに出ません）", "Show their first message (our replies don't appear here)")}</summary>
          <p className="mt-1 whitespace-pre-wrap break-words">{e.detail}</p>
        </details>
      ) : <p className="text-xs text-gray-600 whitespace-pre-wrap break-words">{e.detail}</p>)}

      {!applicant && canEdit && trialOptions && !["trial", "joined", "closed", "declined"].includes(e.status) && (
        <TrialFromLead e={e} options={trialOptions} lang={lang} t={t} />
      )}
      {/* 体験にも入会にもならずに終わったやりとりを、1回押して片づける（2026-12-29 尚樹「やり取り完了みたいなのも」） */}
      {!applicant && canEdit && (e.status === "new" || e.status === "talking") && (
        <div className="flex flex-wrap items-center gap-2 border border-[var(--portal-line)] bg-white px-3 py-2">
          <button
            type="button" disabled={act.pending}
            onClick={() => { if (window.confirm(t(`${e.name || "この方"}とのやりとりを「完了」にしますか？`, `Mark the conversation with ${e.name || "this person"} as closed?`))) act.run(() => setStatusAction(e.id, e.kind, "closed")); }}
            className="border border-gray-500 bg-white px-3 py-1.5 text-xs font-bold text-gray-800 disabled:opacity-50"
          >
            {t("やりとり完了にする", "Mark as closed")}
          </button>
          <span className="text-[11px] text-gray-500">
            {t("質問に答えて終わった、など。一覧の下に回ります。また連絡が届くと、自動で「やりとり中」に戻ります。",
              "For chats that ended (e.g. a question answered). It moves to the bottom, and comes back to \"In touch\" if they write again.")}
          </span>
        </div>
      )}

      {!canEdit && (
        <p className="text-[11px] text-gray-500">{t("見るだけです。状況・連絡・面談の日時・メモを直せるのは、サム・野口・管理者です。", "View only. Sam, Aimi and admins can change status, contact, interview time and memo.")}</p>
      )}
      <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="block text-[11px] font-bold text-gray-600 mb-1">{t("担当", "Owner")}</span>
          <select
            className={cn(field, "w-full")} disabled={act.pending}
            value={e.ownerManual && e.ownerId ? e.ownerId : "auto"}
            onChange={(ev2) => act.run(() => setOwnerAction(e.id, ev2.target.value))}
          >
            <option value="auto">
              {e.ownerId && !e.ownerManual
                ? t(`自動（いま：${names[e.ownerId] ?? "?"}）`, `Automatic (now: ${names[e.ownerId] ?? "?"})`)
                : e.ownerGuessId
                  ? t(`自動（見込み：${names[e.ownerGuessId] ?? "?"}）`, `Automatic (likely: ${names[e.ownerGuessId] ?? "?"})`)
                  : t("自動", "Automatic")}
            </option>
            {ownerOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <span className="block text-[10px] text-gray-500 mt-0.5">
            {t("自動：メールは返信の文の名前から。LINE・WhatsApp は「返信済み」を押した人・体験を登録した人・メモを書いた人。選ぶと、その人で止まります。",
              "Automatic: for email, from the name in our reply; for LINE/WhatsApp, whoever pressed \"Replied\", registered the trial or wrote the memo. Picking a name locks it.")}
          </span>
        </label>
        <label className="block">
          <span className="block text-[11px] font-bold text-gray-600 mb-1">{t("状況", "Status")}</span>
          <select
            className={cn(field, "w-full")} disabled={act.pending}
            value={e.statusManual ? e.status : "auto"}
            onChange={(ev) => act.run(() => setStatusAction(e.id, e.kind, ev.target.value))}
          >
            <option value="auto">{t(`自動（いま：${statusLabel(e.kind, e.status, false)}）`, `Automatic (now: ${statusLabel(e.kind, e.status, true)})`)}</option>
            {statuses.map((s) => <option key={s} value={s}>{statusLabel(e.kind, s, en)}</option>)}
          </select>
          <span className="block text-[10px] text-gray-500 mt-0.5">
            {t("連絡・面談の日時に合わせて、前に進みます（手で選んだあとも）。止まるのは「採用」「見送り」だけです。",
              "It moves forward with contact and interview dates, even after you pick one. Only \"Hired\" and \"Declined\" stay put.")}
          </span>
        </label>

        <div>
          <span className="block text-[11px] font-bold text-gray-600 mb-1">{applicant ? t("連絡", "Contact") : t("返信", "Reply")}</span>
          <div className="flex gap-1.5">
            {[false, true].map((v) => (
              <button
                key={String(v)} type="button" disabled={act.pending || e.contacted === v && e.contactedManual}
                onClick={() => act.run(() => setContactedAction(e.id, v))}
                className={cn(small, e.contacted === v ? "bg-navy-900 text-white border-navy-900" : "bg-white text-blue-700 border-[var(--portal-line)]")}
              >
                {applicant ? (v ? t("連絡済み", "Contacted") : t("未連絡", "Not contacted")) : (v ? t("返信済み", "Replied") : t("未返信", "Not replied"))}
              </button>
            ))}
          </div>
          <span className="block text-[10px] text-gray-500 mt-0.5">
            {isLine
              ? t("LINEは返信が記録されないので、返したら「返信済み」を押してください。", "LINE replies are not recorded — press \"Replied\" after you answer.")
              : e.source === "whatsapp"
              ? t("WhatsApp は、ポータルとつないだあとは、アプリから返すと自動で「返信済み」になります。手で足した人は押してください。", "Once WhatsApp is connected, replying in the app marks this automatically. Press it for people added by hand.")
              : !repliesTracked(e.source)
              ? t(`${sourceLabel(e.source, false)}は返信が記録されないので、返したら押してください。`, `${sourceLabel(e.source, true)} replies are not recorded — press it after you answer.`)
              : e.contactedManual
                ? t("手で決めた値です（自動では変わりません）。", "Set by hand (won't change automatically).")
                : t("Gmail でこちらから送ると、自動で済みになります。", "Becomes done automatically when we email them from Gmail.")}
          </span>
        </div>

        {applicant && (
          <div>
            <span className="block text-[11px] font-bold text-gray-600 mb-1">{t("面談の日時", "Interview time")}</span>
            <div className="flex flex-wrap gap-1.5">
              <input type="datetime-local" step={300} className={field} value={interview} onChange={(ev) => setInterview(ev.target.value)} />
              <button type="button" disabled={act.pending || !interview}
                onClick={() => act.run(() => setInterviewAction(e.id, interview, toSchedule ? { participantIds: people } : undefined))}
                className={cn(small, "bg-navy-900 text-white border-navy-900")}>{t("保存", "Save")}</button>
              {e.interviewAt && (
                <button type="button" disabled={act.pending} onClick={() => act.run(() => setInterviewAction(e.id, ""), () => setInterview(""))}
                  className={cn(small, "bg-white text-blue-700 border-[var(--portal-line)]")}>{t("消す", "Clear")}</button>
              )}
            </div>
            {staff.length > 0 && (
              <div className="mt-2 border border-[var(--portal-line)] bg-white p-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
                  <input type="checkbox" checked={toSchedule} onChange={(ev2) => setToSchedule(ev2.target.checked)} className="w-4 h-4 accent-blue-600" />
                  {ev ? t("スケジュールの予定も直す", "Also update the schedule entry") : t("スケジュールにも入れる", "Also add to the schedule")}
                </label>
                {toSchedule && (
                  <>
                    <span className="block text-[10px] text-gray-500 mt-1 mb-1">{t("参加者（選んだ人のスケジュールに入り、LINE で知らせます）", "Attendees (added to their schedules and notified on LINE)")}</span>
                    <div className="flex flex-wrap gap-1">
                      {staff.map((m) => {
                        const on = people.includes(m.id);
                        return (
                          <button key={m.id} type="button" onClick={() => togglePerson(m.id)}
                            className={cn("border px-2 py-1 text-[11px]", on ? "bg-navy-900 text-white border-navy-900" : "bg-white text-gray-700 border-[var(--portal-line)]")}>
                            {m.id === currentMemberId ? t(`${m.name}（自分）`, `${m.name} (me)`) : m.name}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
            <span className="block text-[10px] text-gray-500 mt-0.5">
              {e.interviewManual
                ? t("手で入れた日時です。消すと、スケジュールの「面談」の予定から自動で入ります。", "Entered by hand. Clear it to take the time from a \"面談\" schedule entry.")
                : t("スケジュールに「面談」と名前の入った予定があれば、自動で入ります。", "Filled automatically from a schedule entry with \"面談\" and their name.")}
            </span>
          </div>
        )}

        <div className={cn(!applicant && "md:col-span-2")}>
          <span className="block text-[11px] font-bold text-gray-600 mb-1">{t("メモ", "Memo")}</span>
          <textarea rows={2} className={cn(field, "w-full")} value={memo} onChange={(ev) => setMemo(ev.target.value)} maxLength={2000} />
          <button type="button" disabled={act.pending || memo === (e.memo ?? "")} onClick={() => act.run(() => setMemoAction(e.id, memo))}
            className={cn(small, "mt-1 bg-navy-900 text-white border-navy-900")}>{t("メモを保存", "Save memo")}</button>
        </div>
      </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        {act.error && <p className="text-xs text-red-600">{act.error}</p>}
        {act.pending && <p className="text-xs text-gray-500">{t("保存しています…", "Saving…")}</p>}
        {isAdmin && (
          <button
            type="button" disabled={act.pending}
            onClick={() => act.run(() => setHiddenAction(e.id, !e.hidden))}
            className={cn(small, "ml-auto bg-white text-gray-600 border-gray-300")}
          >
            {e.hidden
              ? t("一覧に戻す", "Put back on the list")
              : applicant ? t("一覧から外す", "Remove from the list") : t("お客さまではない（一覧から外す）", "Not a client (remove from the list)")}
          </button>
        )}
      </div>
    </div>
  );
}

function AddApplicant({ kind, t, lang, onDone }: { kind: PipelineKind; t: T; lang: Lang; onDone: () => void }) {
  const act = useAction();
  const lead = kind === "lead";
  const sources: readonly string[] = lead ? LEAD_MANUAL_SOURCES : APPLICANT_MANUAL_SOURCES;
  const [f, setF] = useState({ name: "", source: lead ? "whatsapp" : "instagram", email: "", phone: "", area: "", detail: "", firstAt: "" });
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: ev.target.value });
  const field = "border border-[var(--portal-line)] bg-white px-2 py-1.5 text-sm w-full";
  const lbl = "block text-[11px] font-bold text-gray-600 mb-1";
  return (
    <div className="border border-[var(--portal-navy)] bg-white p-3 space-y-2">
      <p className="text-sm font-bold text-gray-900">
        {lead
          ? t("新規のお客さまを手で足す（WhatsApp・Instagram・Threads・電話・紹介など）", "Add a new client by hand (WhatsApp, Instagram, Threads, phone, referral…)")
          : t("応募者を手で足す（Instagram・LINE・紹介など）", "Add an applicant by hand (Instagram, LINE, referral…)")}
      </p>
      <div className="grid gap-2 md:grid-cols-3">
        <label><span className={lbl}>{t("名前（必須）", "Name (required)")}</span><input className={field} value={f.name} onChange={set("name")} maxLength={100} /></label>
        <label>
          <span className={lbl}>{t("どこでやりとりしているか", "Where you're talking")}</span>
          <select className={field} value={f.source} onChange={set("source")}>
            {sources.map((s) => <option key={s} value={s}>{sourceLabel(s, lang === "en")}</option>)}
          </select>
        </label>
        <label><span className={lbl}>{lead ? t("最初の連絡の日", "First contact") : t("届いた日", "Received")}</span><input type="date" className={field} value={f.firstAt} onChange={set("firstAt")} /></label>
        <label><span className={lbl}>{t("メール（あれば）", "Email (optional)")}</span><input type="email" className={field} value={f.email} onChange={set("email")} /></label>
        <label><span className={lbl}>{t("電話（あれば）", "Phone (optional)")}</span><input className={field} value={f.phone} onChange={set("phone")} maxLength={40} /></label>
        <label><span className={lbl}>{t("地域・希望エリア", "Area")}</span><input className={field} value={f.area} onChange={set("area")} maxLength={200} /></label>
        <label className="md:col-span-3"><span className={lbl}>{lead ? t("ひとこと（WhatsApp の番号・Instagram のアカウント名・どんな相談か）", "Note (WhatsApp number, Instagram handle, what they asked)") : t("ひとこと（どんな人か）", "Note")}</span><input className={field} value={f.detail} onChange={set("detail")} maxLength={300} /></label>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button" disabled={act.pending || !f.name.trim()}
          onClick={() => act.run(() => addApplicantAction({ ...f, kind }), onDone)}
          className="border border-[var(--portal-navy)] bg-navy-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
        >
          {act.pending ? t("足しています…", "Adding…") : t("足す", "Add")}
        </button>
        <button type="button" onClick={onDone} className="text-xs text-gray-500 underline">{t("やめる", "Cancel")}</button>
        {act.error && <p className="text-xs text-red-600">{act.error}</p>}
      </div>
    </div>
  );
}
