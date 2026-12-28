"use client";

import { useState, useMemo, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  MapPin, ChevronDown, Clock,
  Dumbbell, FlaskConical, CheckCircle, XCircle, UserRound, Users,
  Calendar, Ticket, StickyNote, Pencil,
  ChevronLeft, ChevronRight, List, LayoutGrid,
  Plus, Trash2, X, CalendarPlus, RotateCcw, Lock, Wallet, CopyPlus, Handshake, ClipboardList,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { Handover, type HandoverLesson, type HandoverTrial } from "./handover";
import { LessonNoteEditor } from "./lesson-note";
import { canWriteLessonNote } from "@/lib/lessons-types";
import { Spinner } from "@/components/ui/spinner";
import { MemberLabel } from "@/components/ui/member-label";
import { AuthorStamp } from "@/components/ui/author-stamp";
import { CustomerPicker } from "@/components/ui/customer-picker";
import { PageTitle, tabsWrap, tabButton, tabCount } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import { EVENT_COLORS, EVENT_COLOR_NAME, type EventColor } from "@/lib/personal-events-types";
import { tallyLessons, tallyTotal, tallyRowTotal, tallyForMember, pinTallyRow } from "@/lib/schedule-tally";
import {
  createPersonalEventsAction, updatePersonalEventAction, deletePersonalEventAction,
  createHourlyTaskAction, updateHourlyTaskAction, deleteHourlyTaskAction, setHourlyTaskStatusAction,
} from "./actions";
import type { Member } from "@/lib/members";
import type { Customer } from "@/lib/customers-types";
import type { Lesson } from "@/lib/lessons-types";
import type { SessionPass } from "@/lib/session-passes-types";
import type { CustomerPlanRecord } from "@/lib/customer-plans-types";
import type { RentalGym } from "@/lib/rental-gyms";
import type { Store } from "@/lib/stores";
import type { FctStore } from "@/lib/fct-stores";
import type { AvenirStore } from "@/lib/avenir-stores";
import type { CustomerVenueFee } from "@/lib/customer-venue-fees-types";
import type { HourlyTask } from "@/lib/hourly-tasks-types";
import { LessonForm } from "../lessons/regular/regular-lessons-client";
import { MultiDateCalendar } from "@/components/ui/multi-date-calendar";
import { TimeSelect } from "@/components/ui/time-select";
import { holidayName, HOLIDAY_EN } from "@/lib/jp-holidays";
import { createLessonAction, createLessonsAction, updateLessonAction, deleteLessonAction, setLessonStatusAction } from "../lessons/regular/actions";
import { setTrialLessonStatusAction } from "../lessons/trial/actions";
import { assertActionOk } from "@/lib/action-result";
import { useLang } from "@/components/i18n/lang-provider";
import { courseLabel, type Lang } from "@/lib/i18n";

export type ScheduleItem = {
  id: string;
  type: "regular" | "trial" | "personal" | "hourly";
  /**
   * 絞り込んでいる担当者から見て「自分は指導しないが、担当営業である回」。
   * 自分が教える回と混ざると見分けがつかないので、画面でしるしを付けるために使う。
   * 絞り込んだときに、その場で入れる。
   */
  salesOnly?: boolean;
  customerName: string;
  scheduledAt: string;
  endAt?: string;
  allDay?: boolean;
  color?: EventColor;
  location?: string;
  course?: string;
  passOrdinal?: number;  // 回数券の何回目の利用か（通常レッスンで回数券使用時のみ）
  passPending?: boolean; // 仮押さえ（コースは回数券だが、回数券がまだ付いていない）
  passUnpaid?: boolean;  // 使う回数券に入金の記録が無い（未払い）
  passTotal?: number;    // その回数券の総回数
  status: "scheduled" | "completed" | "cancelled" | "cancelled_same_day";
  trainerId?: string;
  trainerName?: string;
  trainerAvatarUrl?: string;
  salesId?: string;
  salesName?: string;
  salesAvatarUrl?: string;
  ownerId?: string;
  ownerName?: string;
  ownerAvatarUrl?: string;
  createdById?: string;
  createdByName?: string;
  createdAt?: string;
  updatedByName?: string;
  updatedAt?: string;
  note?: string;
  /** 体験の記録（trial_lessons.handover_note。通常レッスンは note が記録） */
  handoverNote?: string;
  /** 2名で受けた体験の2人目（2026-11-23〜）。引き継ぎは2人目の分を別に持つ */
  pairCustomerId?: string;
  pairCustomerName?: string;
  pairHandoverNote?: string;
  contracted?: boolean | null;
  participantIds?: string[];
  participantNames?: string[];
  notify?: boolean;
  storeId?: string;
  customerId?: string;
  /**
   * 引き継ぎ（前回までの記録と、最初の体験）。
   * 絞り込む前の全部から作る。絞り込んだあとだと、他のトレーナーが担当した回が
   * 消えてしまい引き継ぎにならない。
   */
  handover?: { trial?: HandoverTrial; history: HandoverLesson[] };
  isPrivate?: boolean;
};

// ─── 個人予定の色 ─────────────────────────────────────
const COLOR_MAP: Record<EventColor, { dot: string; chip: string; accent: string; swatch: string }> = {
  blue:   { dot: "bg-blue-500",   chip: "bg-blue-100 text-blue-700",     accent: "bg-blue-500",   swatch: "bg-blue-500" },
  green:  { dot: "bg-green-500",  chip: "bg-green-100 text-green-700",   accent: "bg-green-500",  swatch: "bg-green-500" },
  red:    { dot: "bg-red-500",    chip: "bg-red-100 text-red-700",       accent: "bg-red-500",    swatch: "bg-red-500" },
  purple: { dot: "bg-purple-500", chip: "bg-purple-100 text-purple-700", accent: "bg-purple-500", swatch: "bg-purple-500" },
  amber:  { dot: "bg-amber-500",  chip: "bg-amber-100 text-amber-800",   accent: "bg-amber-500",  swatch: "bg-amber-500" },
  pink:   { dot: "bg-pink-500",   chip: "bg-pink-100 text-pink-700",     accent: "bg-pink-500",   swatch: "bg-pink-500" },
  teal:   { dot: "bg-teal-500",   chip: "bg-teal-100 text-teal-800",     accent: "bg-teal-500",   swatch: "bg-teal-500" },
  gray:   { dot: "bg-gray-500",   chip: "bg-gray-200 text-gray-700",     accent: "bg-gray-400",   swatch: "bg-gray-500" },
};

/** 色の意味（スケジュールの上に出す。色だけだと人によって使い方がばらばらになるため。2026-12-28） */
function ColorLegend() {
  const tt = ttOf(useLang());
  return (
    <div className="mb-3 border border-[var(--portal-line)] bg-white px-3 py-2">
      <p className="text-[11px] font-bold text-gray-700 mb-1.5">{tt("色の意味", "What the colours mean")}</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {EVENT_COLORS.map((c) => (
          <li key={c} className="inline-flex items-center gap-1 text-[11px] text-gray-700 whitespace-nowrap">
            <span className={cn("inline-block w-2.5 h-2.5 rounded-full", COLOR_MAP[c].swatch)} />
            {tt(...EVENT_COLOR_NAME[c])}
          </li>
        ))}
      </ul>
      <p className="text-[10px] text-gray-400 mt-1.5">{tt("レッスンは、通常＝紺・体験＝紫で自動で出ます。予定を入れるときは「予定の種類（色）」をこの中から選んでください。", "Sessions show automatically (regular = navy, trial = purple). When you add an event, pick its type from this list.")}</p>
    </div>
  );
}

// ─── 言語（2026-11-18 英語切り替え） ───────────────────
// 各部品は useLang() で言語を受け取り、tt("日本語", "English") で書く。小さな関数には lang を渡す。
// （サーバーは何人ぶんも同時に描くので、言語をファイル共通の変数に置かない）
const ttOf = (lang: Lang) => (ja: string, en: string) => (lang === "en" ? en : ja);

// ─── 日付ユーティリティ（ローカル＝JST） ───────────────
function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * その予定がかかる日（日をまたぐ予定は、終わりの日まで全部。2026-12-07 尚樹「29-30の予定がまたぐとき、30にも表示されるように」）。
 * 終日の予定は、終わりの日（その日の0時で保存）も入れる。時刻つきの予定は、ちょうど0時に終わるならその日は入れない。
 * 入力の間違いで何か月も続く予定にならないよう、最大31日まで。
 */
function spanDayKeys(it: { scheduledAt: string; endAt?: string; allDay?: boolean }): string[] {
  const startAt = new Date(it.scheduledAt);
  const first = startOfDay(startAt);
  const keys = [dayKey(first)];
  if (!it.endAt) return keys;
  const endAt = new Date(it.endAt);
  const lastMs = it.allDay ? endAt.getTime() : endAt.getTime() - 1;
  if (!(lastMs > startAt.getTime())) return keys;
  const last = startOfDay(new Date(lastMs));
  const d = new Date(first);
  for (let i = 0; i < 31 && d < last; i++) {
    d.setDate(d.getDate() + 1);
    keys.push(dayKey(d));
  }
  return keys;
}
const WD_JA = ["日", "月", "火", "水", "木", "金", "土"];
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wdList = (lang: Lang) => (lang === "en" ? WD_EN : WD_JA);

function dayLabel(d: Date, lang: Lang): { main: string; sub: string; accent: boolean } {
  const tt = ttOf(lang);
  const today = startOfDay(new Date());
  const target = startOfDay(d);
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  const sub = `${d.getMonth() + 1}/${d.getDate()}(${wdList(lang)[d.getDay()]})`;
  if (diff === 0) return { main: tt("今日", "Today"), sub, accent: true };
  if (diff === 1) return { main: tt("明日", "Tomorrow"), sub, accent: true };
  if (diff === 2) return { main: tt("明後日", "In 2 days"), sub, accent: false };
  return { main: sub, sub: "", accent: false };
}

function timeStr(iso: string) {
  // タイムゾーンをJST固定にする（サーバ=UTCとクライアント=JSTで表示がズレるのを防ぐ）
  return new Date(iso).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" });
}
/** 月のカレンダーを描く幅（パソコンと同じ。1マス100px）。スマホではこれを画面の幅に縮める */
const GRID_W = 700;
const ZOOM_MAX = 1.6;
function clampZoom(z: number, fit: number) {
  return Math.min(Math.max(z, fit), Math.max(fit, ZOOM_MAX));
}
/** カレンダーのマス用の短い時刻「9:00」（時の頭の0を落とす。サイボウズと同じ書き方） */
function shortTime(iso: string) {
  return timeStr(iso).replace(/^0(\d):/, "$1:");
}
// JSTでの 0:00 からの経過分（時間軸表示の位置計算用）
function jstMinutes(iso: string): number {
  const [h, m] = timeStr(iso).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fullDateStr(iso: string, lang: Lang) {
  return new Date(iso).toLocaleDateString(lang === "en" ? "en-US" : "ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Tokyo" });
}

// 回数券の利用回数表示（例: 3回目/全10回）。回数券未使用のレッスンは null
function passUsageLabel(item: ScheduleItem, lang: Lang): string | null {
  const tt = ttOf(lang);
  if (!item.passOrdinal) return null;
  return item.passTotal ? tt(`${item.passOrdinal}回目/全${item.passTotal}回`, `#${item.passOrdinal} of ${item.passTotal}`) : tt(`${item.passOrdinal}回目`, `#${item.passOrdinal}`);
}

// ─── 今月のレッスン件数（担当者別・顧客別） ─────────────
// 「誰が今月どれだけレッスンを持っているか」を一目で見るためのサマリー。
// 集計ロジックは lib/schedule-tally.ts（純粋関数）にある。

const TALLY_PREVIEW = 8; // 折りたたみ時に見せる行数

/**
 * 今月のレッスン件数サマリー。
 * 絞り込み（担当者・店舗・顧客）には連動させず、常に今月の全レッスンを集計する。
 * 担当者フィルタの初期値が「自分」のため、連動させると他のメンバーの件数が
 * 見えなくなり「人それぞれ何件か」を把握するという目的を満たせないため。
 *
 * 見出しの数字は、管理者は全員の合計、それ以外は自分の担当分。
 * 現場の担当者がまず知りたいのは自分の稼働なので、畳んだ状態でそれが出るようにする。
 * 全員の内訳は開けば見られる（担当者別では自分の行を先頭に固定する）。
 */
function MonthlyLessonSummary({ items, isAdmin, currentMemberId, month }: {
  items: ScheduleItem[]; isAdmin: boolean; currentMemberId?: string;
  /** 表示する月（YYYY-MM）。カレンダーで月を動かすとここも一緒に動く */
  month: string;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<"trainer" | "customer">("trainer");
  const [expanded, setExpanded] = useState(false);

  const showOwn = !isAdmin && !!currentMemberId;

  const rows = useMemo(() => {
    const r = tallyLessons(items, month, by);
    // 担当者別のときだけ自分を先頭へ（顧客別はキーが顧客なので対象外）
    return showOwn && by === "trainer" ? pinTallyRow(r, currentMemberId) : r;
  }, [items, month, by, showOwn, currentMemberId]);

  const total = useMemo(() => tallyTotal(tallyLessons(items, month, "trainer")), [items, month]);
  const own = useMemo(
    () => (currentMemberId ? tallyForMember(items, month, currentMemberId) : null),
    [items, month, currentMemberId],
  );

  // 見出しに出す数字
  const headline = showOwn && own
    ? { done: own.done, total: tallyRowTotal(own) }
    : { done: total.done, total: total.total };

  const visible = expanded ? rows : rows.slice(0, TALLY_PREVIEW);

  return (
    <div className="bg-white border border-[var(--portal-line)] mb-3 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn("w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-gray-50 transition", open && "border-b-2 border-[var(--portal-navy)]")}
      >
        <span aria-hidden className="w-2.5 h-2.5 bg-[var(--portal-gold)] flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900">
            {tt(`${parseInt(month.slice(5), 10)}月のレッスン件数`, `Sessions in ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][parseInt(month.slice(5), 10) - 1]}`)}{showOwn && tt("（自分）", " (mine)")}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">
            {tt("実施済み", "Done")} <span className="font-bold text-green-600">{headline.done}</span>{tt(" 件", "")}
            <span className="mx-1.5 text-gray-300">/</span>
            {tt("合計", "Total")} <span className="font-bold text-blue-600">{headline.total}</span>{tt(" 件", "")}
          </p>
        </div>
        <ChevronDown size={16} className={cn("text-gray-400 flex-shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="px-3 pb-3 pt-3">
          <div className={cn(tabsWrap, "mb-3")}>
            {([["trainer", tt("担当者別", "By coach")], ["customer", tt("顧客別", "By client")]] as const).map(([key, label]) => (
              <button key={key} type="button" onClick={() => { setBy(key); setExpanded(false); }} className={tabButton(by === key, "sm")}>
                {label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <p className="text-xs text-gray-400 py-2">{tt("今月のレッスンはまだありません。", "No sessions this month yet.")}</p>
          ) : (
            <div>
              {visible.map((r) => {
                const isSelf = by === "trainer" && !!currentMemberId && r.key === currentMemberId;
                return (
                  <div key={r.key} className="flex items-center gap-2 py-1.5 border-b border-gray-100 last:border-0">
                    <span className={cn(
                      "flex-1 min-w-0 truncate text-xs",
                      isSelf ? "font-bold text-blue-700" : "font-medium text-gray-700",
                    )}>
                      {r.name}{isSelf && tt("（自分）", " (me)")}
                    </span>
                    <span className="flex-shrink-0 text-[11px] text-gray-400">
                      {tt("実施", "Done")} <span className="text-xs font-bold text-green-600">{r.done}</span>
                      <span className="mx-1 text-gray-300">/</span>
                      {tt("合計", "Total")} <span className="text-xs font-bold text-blue-600">{tallyRowTotal(r)}</span>
                    </span>
                  </div>
                );
              })}
              {rows.length > TALLY_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="w-full text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg py-2 mt-1 transition"
                >
                  {expanded ? tt("閉じる", "Close") : tt(`ほか${rows.length - TALLY_PREVIEW}件を表示`, `Show ${rows.length - TALLY_PREVIEW} more`)}
                </button>
              )}
            </div>
          )}

          {/* 見出しを自分の件数にしているぶん、全員の合計は開いたときに出す */}
          {showOwn && rows.length > 0 && (
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-200">
              <span className="flex-1 min-w-0 text-xs font-semibold text-gray-500">{tt("全員の合計", "Team total")}</span>
              <span className="flex-shrink-0 text-[11px] text-gray-400">
                {tt("実施", "Done")} <span className="text-xs font-bold text-green-600">{total.done}</span>
                <span className="mx-1 text-gray-300">/</span>
                {tt("合計", "Total")} <span className="text-xs font-bold text-blue-600">{total.total}</span>
              </span>
            </div>
          )}

          <p className="text-[11px] text-gray-400 mt-2.5 leading-relaxed">
            {showOwn && tt("上の見出しは自分の担当分です。", "The heading shows your own sessions. ")}
            {tt("合計は実施済み＋未実施（予定）です。通常レッスン＋体験レッスンを数えます（個人予定・業務は含みません）。当日キャンセルは実施済みに数え、白紙キャンセルは数えません。上の絞り込みに関係なく、今月の全件を集計します。",
              "Total = done + still scheduled. Counts regular and trial sessions (not personal events or tasks). Late cancellations count as done; free cancellations don't. Ignores the filters above.")}
          </p>
        </div>
      )}
    </div>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");
function datePart(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function timePart(iso: string) {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function todayDate() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
// "YYYY-MM-DD" に日数を足す
function addDaysStr(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
// "YYYY-MM-DD" に月数を足す
function addMonthsStr(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1 + n, d);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
// "HH:MM" を1時間後にする（同日内に収め、24時を超える場合は23:59で止める）
function addOneHour(time: string): string {
  const [h, m] = time.split(":").map((x) => parseInt(x, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

// ─── 展開詳細の1行 ────────────────────────────────────
function DetailRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 py-1.5">
      <div className="text-gray-400 mt-0.5 flex-shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] text-gray-400">{label}</p>
        <div className="text-xs text-gray-700 mt-0.5">{children}</div>
      </div>
    </div>
  );
}

// ─── ステータスバッジ ─────────────────────────────────
function StatusPill({ status }: { status: ScheduleItem["status"] }) {
  const lang = useLang();
  const tt = ttOf(lang);
  if (status === "scheduled") return null;
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium",
      status === "completed" ? "bg-green-100 text-green-700" :
      status === "cancelled_same_day" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500"
    )}>
      {status === "completed" ? <CheckCircle size={9} /> : <XCircle size={9} />}
      {status === "completed" ? tt("完了", "Done") : status === "cancelled_same_day" ? tt("当日キャンセル", "Late cancel") : tt("キャンセル", "Cancelled")}
    </span>
  );
}

// 個人予定の時刻表示（終日 / 時間範囲）
function personalTimeLabel(item: ScheduleItem, lang: Lang): string {
  const tt = ttOf(lang);
  if (item.allDay) return tt("終日", "All day");
  const start = timeStr(item.scheduledAt);
  if (item.endAt) return `${start}〜${timeStr(item.endAt)}`;
  return start;
}

// ─── 1件のカード（クリックでその場で展開） ───────────────

/**
 * その回の引き継ぎを組み立てる。
 *
 * 履歴は担当トレーナーで絞らない。相手が担当した回を読めないと引き継ぎにならないため。
 * 実施した回（完了・当日キャンセル）だけを対象にする。予定やキャンセルは「やったこと」ではない。
 */
function handoverOf(
  item: ScheduleItem,
  byCustomer: Map<string, ScheduleItem[]>,
  firstTrials?: Record<string, HandoverTrial>,
): { trial?: HandoverTrial; history: HandoverLesson[] } | undefined {
  if (!item.customerId) return undefined;
  const all = byCustomer.get(item.customerId);
  if (!all) return undefined;

  // 最初の体験は、読み込んだ期間より前のこともあるので、サーバーで全期間から選んだものを先に使う
  const fromServer = firstTrials?.[item.customerId];
  const trialItem = fromServer ? undefined : all.find((x) => x.type === "trial" && (x.note || x.handoverNote));
  const history = all
    .filter((x) =>
      x.type === "regular" &&
      x.id !== item.id &&
      x.scheduledAt < item.scheduledAt &&
      (x.status === "completed" || x.status === "cancelled_same_day"))
    // 読み込んだ期間の分は全部渡す（引き継ぎの箱で最初の3回だけ見せ、もっと前はたたむ）
    .reverse()
    .map((x) => ({ id: x.id, scheduledAt: x.scheduledAt, trainerName: x.trainerName, note: x.note }));

  const trial = fromServer
    ?? (trialItem ? { id: trialItem.id, note: trialItem.note, handoverNote: trialItem.handoverNote, trainerName: trialItem.trainerName, scheduledAt: trialItem.scheduledAt } : undefined);
  if (!trial && history.length === 0) return undefined;
  return { trial, history };
}

function LessonCard({
  item, isAdmin, currentMemberId, onEditPersonal, onEditLesson, onDuplicateLesson, onEditHourly, defaultOpen = false,
}: {
  item: ScheduleItem;
  /** 最初から開いた形で出す（カレンダーの予定を押したときの窓） */
  defaultOpen?: boolean;
  isAdmin?: boolean;
  currentMemberId?: string;
  onEditPersonal?: (item: ScheduleItem) => void;
  onEditLesson?: (lessonId: string) => void;
  /** 同じ内容で新しいレッスンを作る（日時だけ変えて登録する用） */
  onDuplicateLesson?: (lessonId: string) => void;
  onEditHourly?: (hourlyId: string) => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const { locked: settingStatus, run: runStatus } = useSubmitLock();
  const isTrial = item.type === "trial";
  const isPersonal = item.type === "personal";
  const isHourly = item.type === "hourly";
  // 押した瞬間に見た目を切り替える。スケジュール画面はデータを11種類読み直すため、
  // サーバーの応答を待っていると数秒固まって「効いてない」ように見えるため。
  const [pendingStatus, setPendingStatus] = useState<ScheduleItem["status"] | null>(null);
  // サーバーの値が届いたら、先に当てていた見た目を解除する
  useEffect(() => { setPendingStatus(null); }, [item.status]);
  const status = pendingStatus ?? item.status;

  const cancelled = status === "cancelled";
  const sameDayCancel = status === "cancelled_same_day";
  const color = item.color ?? "blue";
  // 個人予定は 本人・予定を入れた人・管理者 が直せる（他の人のスケジュールに入れた予定を、入れた人が直せるように）
  const canManage = isPersonal && (isAdmin || item.ownerId === currentMemberId || (!!item.createdById && item.createdById === currentMemberId));
  // 業務の編集/削除は管理者のみ
  const canManageHourly = isHourly && isAdmin;
  // 業務の完了/予定に戻すは、担当者本人と管理者
  const canCompleteHourly = isHourly && (isAdmin || (!!currentMemberId && item.trainerId === currentMemberId));
  // 通常レッスンの編集可否（管理者 or 追加した本人）
  const canEditLesson = item.type === "regular" && (isAdmin || (!!item.createdById && item.createdById === currentMemberId));
  // 記録（備考）だけは担当トレーナーも書ける。
  // 予定を入れたのが別の人でも、担当した本人が書けないと引き継ぎにならないため
  const canWriteNote = item.type === "regular" && canWriteLessonNote(
    currentMemberId ? { id: currentMemberId, isAdmin } : null,
    { trainerMemberId: item.trainerId, createdById: item.createdById },
  );
  // 完了/予定に戻すは「担当トレーナー本人」のみ
  const canCompleteLesson = item.type === "regular" && !!currentMemberId && item.trainerId === currentMemberId;
  // キャンセル・当日キャンセルへの変更も担当トレーナー本人のみ（すでにキャンセル系のときは表示しない）
  const canCancelLesson = canCompleteLesson && !cancelled && !sameDayCancel;
  // 体験の完了/予定に戻すは、担当トレーナー・担当営業・管理者。
  // 完了にしないと売上にもコミッションにも乗らず、追客のリマインドも動かない
  // 体験の引き継ぎは、担当トレーナー・担当営業・予約を入れた人・管理者が書ける（サーバー側と同じ）
  const canWriteTrialHandover = isTrial && (isAdmin
    || (!!currentMemberId && [item.trainerId, item.salesId, item.createdById].some((x) => !!x && x === currentMemberId)));
  const canCompleteTrial = isTrial && (isAdmin
    || (!!currentMemberId && (item.trainerId === currentMemberId || item.salesId === currentMemberId)));

  const hasStaff = isPersonal ? !!item.ownerName : (!!item.trainerName || (isTrial && !!item.salesName));

  const editHref = isTrial ? "/lessons/trial" : "/lessons/regular";

  function handleDelete() {
    if (deleting) return;
    if (!confirm(tt("この予定を削除しますか？", "Delete this event?"))) return;
    runDelete(async () => {
      try {
        assertActionOk(await deletePersonalEventAction(item.id));
        router.refresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Couldn't delete"));
      }
    });
  }

  function handleDeleteHourly() {
    if (deleting) return;
    if (!confirm(tt("この業務を削除しますか？", "Delete this task?"))) return;
    runDelete(async () => {
      try {
        assertActionOk(await deleteHourlyTaskAction(item.id));
        router.refresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Couldn't delete"));
      }
    });
  }

  /** 先に見た目を変え、保存は裏で進める。失敗したら元に戻す */
  function applyStatus(
    next: ScheduleItem["status"],
    save: () => Promise<void>,
    failMessage: string,
  ) {
    const previous = pendingStatus;
    setPendingStatus(next);
    runStatus(async () => {
      try {
        await save();
        router.refresh();
      } catch (e) {
        setPendingStatus(previous);
        alert(e instanceof Error ? e.message : failMessage);
      }
    });
  }

  function handleSetHourlyStatus(next: "completed" | "scheduled") {
    applyStatus(next, async () => {
      assertActionOk(await setHourlyTaskStatusAction(item.id, next));
    }, tt("変更に失敗しました", "Couldn't update"));
  }

  function handleSetTrialStatus(next: "completed" | "scheduled") {
    applyStatus(next, async () => {
      assertActionOk(await setTrialLessonStatusAction(item.id, next));
    }, tt("変更に失敗しました", "Couldn't update"));
  }

  function handleSetStatus(next: "completed" | "scheduled") {
    applyStatus(next, async () => {
      assertActionOk(await setLessonStatusAction(item.id, next));
    }, tt("状態の変更に失敗しました", "Couldn't change the status"));
  }

  function handleCancel(next: "cancelled" | "cancelled_same_day") {
    const label = next === "cancelled_same_day" ? tt("当日キャンセル", "a late cancellation") : tt("キャンセル", "cancelled");
    if (!confirm(tt(`このレッスンを${label}にしますか？`, `Mark this session as ${label}?`))) return;
    applyStatus(next, async () => {
      assertActionOk(await setLessonStatusAction(item.id, next));
    }, tt("状態の変更に失敗しました", "Couldn't change the status"));
  }

  return (
    <div className={cn(
      "bg-white rounded-2xl border border-gray-200 overflow-hidden transition",
      open ? "border-gray-300 shadow-sm" : "hover:border-gray-300",
      cancelled && "opacity-60"
    )}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-stretch gap-3 w-full text-left active:scale-[0.99] transition"
      >
        {/* カラーアクセント */}
        <div className={cn("w-1 flex-shrink-0",
          isPersonal ? COLOR_MAP[color].accent : isTrial ? "bg-purple-400" : isHourly ? "bg-amber-400" : "bg-blue-500"
        )} />

        {/* 時刻 */}
        <div className="flex flex-col items-center justify-center py-3 pl-1 pr-1 min-w-[56px]">
          <span className={cn(
            "font-bold tabular-nums",
            isPersonal && item.allDay ? "text-[11px]" : "text-base",
            cancelled ? "text-gray-400 line-through" : "text-gray-900"
          )}>
            {isPersonal && item.allDay ? tt("終日", "All day") : timeStr(item.scheduledAt)}
          </span>
          {!(isPersonal && item.allDay) && item.endAt && (
            <span className={cn(
              "text-[10px] tabular-nums",
              cancelled ? "text-gray-300 line-through" : "text-gray-400"
            )}>
              〜{timeStr(item.endAt)}
            </span>
          )}
        </div>

        {/* 本文 */}
        <div className="flex-1 min-w-0 py-3 pr-2 border-l border-gray-100 pl-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={cn(
              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold",
              isPersonal ? COLOR_MAP[color].chip : isTrial ? "bg-purple-100 text-purple-700" : isHourly ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
            )}>
              {isPersonal ? <CalendarPlus size={9} /> : isTrial ? <FlaskConical size={9} /> : isHourly ? <Wallet size={9} /> : <Dumbbell size={9} />}
              {isPersonal ? tt(...EVENT_COLOR_NAME[color]) : isTrial ? tt("体験", "Trial") : isHourly ? tt("業務", "Task") : tt("通常", "Session")}
            </span>
            {item.salesOnly && (
              <span
                title={tt("自分は教えませんが、担当営業のお客さまです", "Not your session, but you're the sales rep for this client")}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700"
              >
                <Handshake size={9} /> {tt("営業", "Sales")}
              </span>
            )}
            {item.isPrivate && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-200 text-gray-600">
                <Lock size={9} /> {tt("非公開", "Private")}
              </span>
            )}
            <StatusPill status={status} />
            {/* 見た目は先に変えてしまうので、保存が済んだかどうかの目印を出す。
                これが消えるまではアプリを閉じないでもらう。 */}
            {settingStatus && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700">
                <Spinner size={9} /> {tt("保存中", "Saving")}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-gray-900 mt-1 truncate">{item.customerName}</p>
          <div className="flex items-center gap-x-3 gap-y-0.5 mt-0.5 flex-wrap">
            {item.course && (
              <span className="text-xs text-gray-500">
                {courseLabel(item.course, lang)}
                {item.passOrdinal ? `（${passUsageLabel(item, lang)}）` : ""}
              </span>
            )}
            {item.passPending && (
              <span className="text-xs font-semibold text-red-600">
                {item.status === "scheduled" ? tt("仮押さえ（回数券なし）", "Hold (no pass)") : tt("回数券なし", "No pass")}
              </span>
            )}
            {item.passUnpaid && (
              <span className="text-xs font-semibold text-red-600">{tt("回数券 未払い", "Pass unpaid")}</span>
            )}
            {item.location && (
              <span className="text-xs text-gray-400 flex items-center gap-0.5 min-w-0">
                <MapPin size={10} className="flex-shrink-0" />
                <span className="truncate">{item.location}</span>
              </span>
            )}
          </div>
          {hasStaff && (
            <div className="text-xs text-gray-500 mt-1 flex items-center gap-x-2 gap-y-1 flex-wrap min-w-0">
              {isPersonal && <MemberLabel name={item.ownerName} avatarUrl={item.ownerAvatarUrl} />}
              {!isPersonal && <MemberLabel name={item.trainerName} avatarUrl={item.trainerAvatarUrl} suffix={isTrial ? tt("(ﾄﾚｰﾅｰ)", "(coach)") : undefined} />}
              {isTrial && <MemberLabel name={item.salesName} avatarUrl={item.salesAvatarUrl} suffix={tt("(営業)", "(sales)")} />}
            </div>
          )}
        </div>

        <div className="flex items-center pr-3 text-gray-300">
          <ChevronDown size={16} className={cn("transition-transform", open && "rotate-180")} />
        </div>
      </button>

      {/* 展開詳細 */}
      {open && (
        <div className="border-t border-gray-100 px-4 py-2">
          <DetailRow icon={<Calendar size={13} />} label={tt("日時", "Date & time")}>
            {fullDateStr(item.scheduledAt, lang)} {isPersonal ? personalTimeLabel(item, lang) : (item.endAt ? `${timeStr(item.scheduledAt)}〜${timeStr(item.endAt)}` : timeStr(item.scheduledAt))}
          </DetailRow>
          {isPersonal ? (
            <>
              <DetailRow icon={<UserRound size={13} />} label={tt("作成者", "Owner")}>
                {item.ownerName ? <MemberLabel name={item.ownerName} avatarUrl={item.ownerAvatarUrl} size="sm" /> : "—"}
              </DetailRow>
              {item.participantNames && item.participantNames.length > 0 && (
                <DetailRow icon={<Users size={13} />} label={tt("参加者", "Participants")}>
                  {item.participantNames.join("、")}
                </DetailRow>
              )}
            </>
          ) : isTrial ? (
            <>
              <DetailRow icon={<UserRound size={13} />} label={tt("営業担当", "Sales rep")}>
                {item.salesName ? <MemberLabel name={item.salesName} avatarUrl={item.salesAvatarUrl} size="sm" /> : tt("未設定", "Not set")}
              </DetailRow>
              <DetailRow icon={<UserRound size={13} />} label={tt("トレーナー", "Coach")}>
                {item.trainerName ? <MemberLabel name={item.trainerName} avatarUrl={item.trainerAvatarUrl} size="sm" /> : tt("未設定", "Not set")}
              </DetailRow>
            </>
          ) : isHourly ? (
            <DetailRow icon={<UserRound size={13} />} label={tt("担当者", "Staff")}>
              {item.trainerName ? <MemberLabel name={item.trainerName} avatarUrl={item.trainerAvatarUrl} size="sm" /> : tt("未設定", "Not set")}
            </DetailRow>
          ) : (
            <>
              <DetailRow icon={<UserRound size={13} />} label={tt("担当トレーナー", "Coach")}>
                {item.trainerName ? <MemberLabel name={item.trainerName} avatarUrl={item.trainerAvatarUrl} size="sm" /> : tt("未設定", "Not set")}
              </DetailRow>
              {item.type === "regular" && (
                <DetailRow icon={<UserRound size={13} />} label={tt("担当営業", "Sales rep")}>
                  {item.salesName ? <MemberLabel name={item.salesName} avatarUrl={item.salesAvatarUrl} size="sm" /> : tt("未設定", "Not set")}
                </DetailRow>
              )}
            </>
          )}
          {item.type === "regular" && item.createdByName && (
            <DetailRow icon={<CalendarPlus size={13} />} label={tt("追加者", "Added by")}>{item.createdByName}</DetailRow>
          )}
          {item.course && (
            <DetailRow icon={<Ticket size={13} />} label={tt("コース", "Course")}>
              {courseLabel(item.course, lang)}
              {item.passOrdinal ? (
                <span className="ml-1 font-semibold text-blue-600">{passUsageLabel(item, lang)}</span>
              ) : null}
              {item.passPending && (
                <span className="ml-1 font-semibold text-red-600">
                  {item.status === "scheduled" ? tt("仮押さえ（回数券がありません）", "Hold (no session pass)") : tt("回数券がありません", "No session pass")}
                </span>
              )}
              {item.passUnpaid && (
                <span className="ml-1 font-semibold text-red-600">{tt("未払い（入金の記録がありません）", "Unpaid (no payment recorded)")}</span>
              )}
            </DetailRow>
          )}
          {item.location && <DetailRow icon={<MapPin size={13} />} label={tt("場所", "Location")}>{item.location}</DetailRow>}
          {item.note && (
            <DetailRow icon={<StickyNote size={13} />} label={isPersonal ? tt("メモ", "Memo") : tt("備考", "Notes")}>
              <span className="whitespace-pre-wrap">{item.note}</span>
            </DetailRow>
          )}
          {/* 引き継ぎ。トレーナーが実際に見るのはこの展開カードなので、ここに出す */}
          {open && item.type === "regular" && item.handover && (
            <Handover trial={item.handover.trial} history={item.handover.history} lang={lang} />
          )}
          {open && canWriteNote && <LessonNoteEditor lessonId={item.id} note={item.note} />}
          {isTrial && item.pairCustomerId && (
            <DetailRow icon={<Users size={13} />} label={tt("一緒に受けた方", "Also attended")}>{item.pairCustomerName ?? tt("（2人目）", "(2nd person)")}</DetailRow>
          )}
          {isTrial && item.handoverNote && (
            <DetailRow icon={<ClipboardList size={13} />} label={item.pairCustomerId ? tt(`体験の記録（${item.customerName}様）`, `Trial notes (${item.customerName})`) : tt("体験の記録", "Trial notes")}>
              <span className="whitespace-pre-wrap">{item.handoverNote}</span>
            </DetailRow>
          )}
          {open && canWriteTrialHandover && <LessonNoteEditor lessonId={item.id} note={item.handoverNote} trial forName={item.pairCustomerId ? item.customerName : undefined} />}
          {isTrial && item.pairCustomerId && item.pairHandoverNote && (
            <DetailRow icon={<ClipboardList size={13} />} label={tt(`体験の記録（${item.pairCustomerName ?? "2人目"}様）`, `Trial notes (${item.pairCustomerName ?? "2nd person"})`)}>
              <span className="whitespace-pre-wrap">{item.pairHandoverNote}</span>
            </DetailRow>
          )}
          {open && canWriteTrialHandover && item.pairCustomerId && (
            <LessonNoteEditor lessonId={item.id} note={item.pairHandoverNote} trial who="pair" forName={item.pairCustomerName ?? tt("2人目", "2nd person")} />
          )}
          <AuthorStamp
            createdByName={item.createdByName}
            createdAt={item.createdAt}
            updatedByName={item.updatedByName}
            updatedAt={item.updatedAt}
            className="mt-2 pt-2 border-t border-gray-50"
          />
          {canManage && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => onEditPersonal?.(item)}
                className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition"
              >
                <Pencil size={13} /> {tt("編集", "Edit")}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl py-2 px-4 transition disabled:opacity-50"
              >
                <Trash2 size={13} /> {deleting ? tt("削除中…", "Deleting…") : tt("削除", "Delete")}
              </button>
            </div>
          )}
          {/* 業務の完了切り替え。押せる場所がないと「予定」のまま残り、支払いから漏れる */}
          {canCompleteHourly && status !== "cancelled" && (
            status === "completed" ? (
              <button
                type="button"
                onClick={() => handleSetHourlyStatus("scheduled")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition disabled:opacity-50"
              >
                <RotateCcw size={13} /> {tt("予定に戻す", "Back to scheduled")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSetHourlyStatus("completed")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-xl py-2 transition disabled:opacity-50"
              >
                <CheckCircle size={13} /> {tt("完了にする", "Mark done")}
              </button>
            )
          )}
          {canManageHourly && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => onEditHourly?.(item.id)}
                className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition"
              >
                <Pencil size={13} /> {tt("編集", "Edit")}
              </button>
              <button
                type="button"
                onClick={handleDeleteHourly}
                disabled={deleting}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl py-2 px-4 transition disabled:opacity-50"
              >
                <Trash2 size={13} /> {deleting ? tt("削除中…", "Deleting…") : tt("削除", "Delete")}
              </button>
            </div>
          )}
          {canCompleteLesson && !cancelled && (
            status === "completed" ? (
              <button
                type="button"
                onClick={() => handleSetStatus("scheduled")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition disabled:opacity-50"
              >
                <RotateCcw size={13} /> {tt("予定に戻す", "Back to scheduled")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSetStatus("completed")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-xl py-2 transition disabled:opacity-50"
              >
                <CheckCircle size={13} /> {tt("完了にする", "Mark done")}
              </button>
            )
          )}
          {canCancelLesson && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCancel("cancelled_same_day")}
                disabled={settingStatus}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl py-2 transition disabled:opacity-50"
              >
                <XCircle size={13} /> {tt("当日キャンセル", "Late cancel")}
              </button>
              <button
                type="button"
                onClick={() => handleCancel("cancelled")}
                disabled={settingStatus}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition disabled:opacity-50"
              >
                <XCircle size={13} /> {tt("キャンセル", "Cancel")}
              </button>
            </div>
          )}
          {(canEditLesson || (item.type === "regular" && onDuplicateLesson)) && (
            <div className="mt-2 flex gap-2">
              {canEditLesson && (
                <button
                  type="button"
                  onClick={() => onEditLesson?.(item.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition"
                >
                  <Pencil size={13} /> {tt("編集", "Edit")}
                </button>
              )}
              {item.type === "regular" && onDuplicateLesson && (
                <button
                  type="button"
                  onClick={() => onDuplicateLesson(item.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-medium text-blue-600 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl py-2 transition"
                >
                  <CopyPlus size={13} /> {tt("複製", "Duplicate")}
                </button>
              )}
            </div>
          )}
          {/* 体験の完了切り替え。契約結果の記録まで待つと売上・追客が止まるため、その場で押せるようにする */}
          {canCompleteTrial && !cancelled && (
            status === "completed" ? (
              <button
                type="button"
                onClick={() => handleSetTrialStatus("scheduled")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition disabled:opacity-50"
              >
                <RotateCcw size={13} /> {tt("予定に戻す", "Back to scheduled")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSetTrialStatus("completed")}
                disabled={settingStatus}
                className="mt-2 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-green-600 hover:bg-green-700 rounded-xl py-2 transition disabled:opacity-50"
              >
                <CheckCircle size={13} /> {tt("完了にする", "Mark done")}
              </button>
            )
          )}
          {isTrial && isAdmin && (
            <Link
              href={editHref}
              className="mt-2 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl py-2 transition"
            >
              <Pencil size={13} /> {tt("体験レッスン管理で編集", "Edit in trial sessions")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 日付グループ ─────────────────────────────────────
function DayGroup({
  date, items, isAdmin, currentMemberId, onEditPersonal, onEditLesson, onDuplicateLesson, onEditHourly,
}: {
  date: Date;
  items: ScheduleItem[];
  isAdmin?: boolean;
  currentMemberId?: string;
  onEditPersonal?: (item: ScheduleItem) => void;
  onEditLesson?: (lessonId: string) => void;
  onDuplicateLesson?: (lessonId: string) => void;
  onEditHourly?: (hourlyId: string) => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const { main, sub, accent } = dayLabel(date, lang);
  return (
    <div>
      {/* 日付の帯。今日・明日は金の線 */}
      <div className={cn(
        "flex items-baseline gap-2 px-2.5 py-1.5 mb-2 bg-blue-100 border-l-[5px]",
        accent ? "border-gold-500" : "border-[var(--portal-navy)]",
      )}>
        <span className="text-sm font-bold text-blue-700">{main}</span>
        {sub && <span className="text-xs text-gray-600">{sub}</span>}
        <span className="text-xs font-bold text-blue-700 ml-auto">{items.length}{tt("件", "")}</span>
      </div>
      <div className="space-y-2">
        {items.map((it) => (
          <LessonCard key={`${it.type}-${it.id}`} item={it} isAdmin={isAdmin}
            currentMemberId={currentMemberId} onEditPersonal={onEditPersonal} onEditLesson={onEditLesson} onDuplicateLesson={onDuplicateLesson} onEditHourly={onEditHourly} />
        ))}
      </div>
    </div>
  );
}

function keyToYmd(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${y}-${pad2(m + 1)}-${pad2(d)}`; // dayKey の月は0始まり
}

// ─── 月グリッドカレンダー（サイボウズ風） ─────────────────
function CalendarView({
  items, isAdmin, currentMemberId, onEditPersonal, onEditLesson, onDuplicateLesson, onEditHourly, onAddPersonal, onAddLesson, onAddHourly, cursor, setCursor,
}: {
  items: ScheduleItem[];
  isAdmin?: boolean;
  currentMemberId?: string;
  onEditPersonal?: (item: ScheduleItem) => void;
  onEditLesson?: (lessonId: string) => void;
  onDuplicateLesson?: (lessonId: string) => void;
  onEditHourly?: (hourlyId: string) => void;
  onAddPersonal?: (ymd: string) => void;
  onAddLesson?: (ymd: string) => void;
  onAddHourly?: (ymd: string) => void;
  /** 表示中の月（その月の1日）。件数サマリーと揃えるため親が持つ */
  cursor: Date;
  setCursor: Dispatch<SetStateAction<Date>>;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const [selectedKey, setSelectedKey] = useState<string | null>(() => dayKey(startOfDay(new Date())));
  const [addOpen, setAddOpen] = useState(false);
  const [quickAddKey, setQuickAddKey] = useState<string | null>(null);
  // カレンダーの予定を押したときに開く窓（サイボウズのように1件ずつ。2026-12-08 尚樹）。
  // 中身は下の一覧と同じ LessonCard を、最初から開いた形で出す。データは画面にもうあるので、読み込みは無く、すぐ開く。
  // 押したものを「種類-id」で覚えて、毎回 items から引く（保存して読み直したら、窓の中も新しい内容になる。消したら窓も閉じる）。
  const [openItemKey, setOpenItemKey] = useState<string | null>(null);
  const openItem = openItemKey ? items.find((x) => `${x.type}-${x.id}` === openItemKey) : undefined;
  useEffect(() => {
    if (!openItemKey) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenItemKey(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openItemKey]);
  const addChoices = [onAddLesson, onAddPersonal, onAddHourly].filter(Boolean).length;
  function startQuickAdd(k: string) {
    const ymd = keyToYmd(k);
    if (addChoices === 1) {
      if (onAddLesson) onAddLesson(ymd);
      else if (onAddPersonal) onAddPersonal(ymd);
      else onAddHourly?.(ymd);
      return;
    }
    setQuickAddKey(k);
  }

  // ── カレンダーの拡大・縮小（スマホ） ──
  // calFit＝画面の幅に収まる倍率（1以上なら縮めない）。calZoom＝今の倍率（calFit〜ZOOM_MAX）。
  const calWrapRef = useRef<HTMLDivElement>(null);
  const calGridRef = useRef<HTMLDivElement>(null);
  const [calFit, setCalFit] = useState(1);
  const [calZoomRaw, setCalZoomRaw] = useState<number | null>(null); // null＝全体（画面の幅）
  const calZoom = clampZoom(calZoomRaw ?? calFit, calFit);
  const zoomRef = useRef(calZoom);
  useEffect(() => { zoomRef.current = calZoom; }, [calZoom]);
  function setCalZoom(z: number) {
    const v = clampZoom(z, calFit);
    setCalZoomRaw(v <= calFit + 0.001 ? null : v);
  }
  function zoomBy(f: number) {
    const wrap = calWrapRef.current;
    const old = zoomRef.current;
    const next = clampZoom(old * f, calFit);
    setCalZoom(next);
    // 画面のまん中を中心に広げる・縮める
    if (wrap) {
      const cx = (wrap.scrollLeft + wrap.clientWidth / 2) / old;
      requestAnimationFrame(() => { wrap.scrollLeft = cx * next - wrap.clientWidth / 2; });
    }
  }
  useEffect(() => {
    const wrap = calWrapRef.current;
    if (!wrap) return;
    const update = () => setCalFit(Math.min(1, wrap.clientWidth / GRID_W));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const wrap = calWrapRef.current;
    const grid = calGridRef.current;
    if (!wrap || !grid || calFit >= 1) return;
    let pinch: { dist: number; zoom: number } | null = null;
    let live = zoomRef.current;
    let raf = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) { pinch = { dist: dist(e.touches), zoom: zoomRef.current }; live = zoomRef.current; }
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault(); // ページ全体の拡大ではなく、カレンダーだけを拡大する
      const t0 = e.touches[0], t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) / 2, midY = (t0.clientY + t1.clientY) / 2;
      const next = clampZoom(pinch.zoom * (dist(e.touches) / pinch.dist), calFit);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const old = live;
        if (Math.abs(next - old) < 0.002) return;
        const wrapLeft = wrap.getBoundingClientRect().left;
        const top0 = grid.getBoundingClientRect().top;
        const cx = (wrap.scrollLeft + midX - wrapLeft) / old; // 指の間の点（カレンダーの中の位置）
        const cy = (midY - top0) / old;
        grid.style.zoom = String(next);
        live = next;
        wrap.scrollLeft = cx * next - (midX - wrapLeft);
        const top1 = grid.getBoundingClientRect().top;
        window.scrollBy(0, top1 + cy * next - midY);
      });
    };
    const onEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        pinch = null;
        cancelAnimationFrame(raf);
        zoomRef.current = live;
        setCalZoomRaw(live <= calFit + 0.001 ? null : live);
      }
    };
    // iPhone の Safari は、ページ全体の拡大を gesture のイベントで行うので止める
    const stopGesture = (e: Event) => e.preventDefault();
    wrap.addEventListener("touchstart", onStart, { passive: true });
    wrap.addEventListener("touchmove", onMove, { passive: false });
    wrap.addEventListener("touchend", onEnd);
    wrap.addEventListener("touchcancel", onEnd);
    wrap.addEventListener("gesturestart", stopGesture as EventListener, { passive: false } as AddEventListenerOptions);
    wrap.addEventListener("gesturechange", stopGesture as EventListener, { passive: false } as AddEventListenerOptions);
    return () => {
      cancelAnimationFrame(raf);
      wrap.removeEventListener("touchstart", onStart);
      wrap.removeEventListener("touchmove", onMove);
      wrap.removeEventListener("touchend", onEnd);
      wrap.removeEventListener("touchcancel", onEnd);
      wrap.removeEventListener("gesturestart", stopGesture as EventListener);
      wrap.removeEventListener("gesturechange", stopGesture as EventListener);
    };
  }, [calFit]);

  // 日付キー → アイテム配列
  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const it of items) {
      for (const k of spanDayKeys(it)) {
        if (!map.has(k)) map.set(k, []);
        map.get(k)!.push(it);
      }
    }
    for (const arr of map.values()) arr.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    return map;
  }, [items]);

  // グリッド（前後の埋めセル含む）
  const weeks = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay()); // 週初め(日)へ
    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      cells.push(d);
    }
    // 最終週が当月を含まなければ削る（5週で収まる場合）
    const trimmed = cells.slice(35).some((d) => d.getMonth() === cursor.getMonth())
      ? cells
      : cells.slice(0, 35);
    const w: Date[][] = [];
    for (let i = 0; i < trimmed.length; i += 7) w.push(trimmed.slice(i, i + 7));
    return w;
  }, [cursor]);

  const todayKey = dayKey(startOfDay(new Date()));
  const selectedItems = selectedKey ? byDay.get(selectedKey) ?? [] : [];

  const monthLabel = tt(`${cursor.getFullYear()}年${cursor.getMonth() + 1}月`, cursor.toLocaleDateString("en-US", { year: "numeric", month: "long" }));

  return (
    <div>
      {/* 月ナビ */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
          className="w-9 h-9 flex items-center justify-center rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition"
          aria-label={tt("前の月", "Previous month")}
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-gray-900">{monthLabel}</h2>
          <button
            onClick={() => { const t = new Date(); setCursor(new Date(t.getFullYear(), t.getMonth(), 1)); setSelectedKey(todayKey); }}
            className="text-xs font-medium text-blue-600 px-2 py-1 rounded-lg hover:bg-blue-50 transition"
          >
            {tt("今月", "This month")}
          </button>
        </div>
        <button
          onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
          className="w-9 h-9 flex items-center justify-center rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition"
          aria-label={tt("次の月", "Next month")}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* サイボウズ風の月のカレンダー（2026-12-07 尚樹「17:00-18:00 も横一列に。ズームや引くもスムーズに」）
          いつもパソコンと同じ幅（GRID_W）で描き、スマホでは画面の幅に縮めて見せる（CSS の zoom）。
          2本の指で広げる／つまむと拡大・縮小、横は指でずらす。「－ ＋ 全体」のボタンでも変えられる。
          マスの中は どの端末でも同じ書き方（時刻「17:00-18:00」／お客さま名／担当のフルネーム）。 */}
      {calFit < 1 && (
        <div className="flex items-center justify-end gap-1.5 mb-1.5 text-xs text-gray-500">
          <span className="mr-auto text-[11px] text-gray-400">{tt("2本の指で拡大・縮小できます", "Pinch with two fingers to zoom")}</span>
          <button type="button" onClick={() => zoomBy(1 / 1.25)} aria-label={tt("縮小", "Zoom out")}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 text-base font-bold">－</button>
          <button type="button" onClick={() => zoomBy(1.25)} aria-label={tt("拡大", "Zoom in")}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 text-base font-bold">＋</button>
          <button type="button" onClick={() => setCalZoom(calFit)}
            className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-gray-700 font-semibold">{tt("全体", "Fit")}</button>
        </div>
      )}
      <div
        ref={calWrapRef}
        className="-mx-4 md:mx-0 overflow-x-auto overscroll-x-contain"
        style={{ touchAction: "pan-x pan-y" }}
      >
      <div
        ref={calGridRef}
        style={calFit < 1 ? { width: GRID_W, zoom: calZoom } : undefined}
      >
      {/* 曜日ヘッダー */}
      <div className="grid grid-cols-7 mb-1">
        {wdList(lang).map((w, i) => (
          <div key={w} className={cn(
            "text-center text-xs font-bold py-1.5",
            i === 0 ? "text-red-500" : i === 6 ? "text-blue-500" : "text-gray-600"
          )}>{w}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 border-t border-l border-gray-200">
        {weeks.flat().map((d) => {
          const k = dayKey(d);
          const dayItems = byDay.get(k) ?? [];
          const inMonth = d.getMonth() === cursor.getMonth();
          const isToday = k === todayKey;
          const isSelected = k === selectedKey;
          const holiday = holidayName(d.getFullYear(), d.getMonth() + 1, d.getDate());
          const redDay = d.getDay() === 0 || !!holiday;
          return (
            <div
              key={k}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedKey(k)}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setSelectedKey(k); } }}
              className={cn(
                "min-w-0 min-h-[100px] border-r border-b border-gray-200 p-1 text-left flex flex-col gap-0.5 transition cursor-pointer",
                isSelected ? "bg-blue-50 ring-2 ring-inset ring-blue-500"
                  : !inMonth ? "bg-gray-50"
                  : holiday ? "bg-red-100/60 hover:bg-red-100"
                  : "bg-white hover:bg-blue-50/40"
              )}
            >
              {/* 日付と祝日の名前（サイボウズと同じく、祝日は日曜と同じ赤・マスはうすい赤） */}
              <div className="flex items-center gap-1 min-w-0">
                <span className={cn(
                  "text-xs font-bold w-5 h-5 flex-shrink-0 flex items-center justify-center rounded-full",
                  isToday ? "bg-blue-600 text-white" :
                  !inMonth ? (redDay ? "text-red-300" : "text-gray-300") :
                  redDay ? "text-red-500" : d.getDay() === 6 ? "text-blue-500" : "text-gray-700"
                )}>{d.getDate()}</span>
                {holiday && (
                  <span className={cn("text-[11px] font-semibold truncate", inMonth ? "text-red-500" : "text-red-300")}>
                    {lang === "en" ? HOLIDAY_EN[holiday] ?? holiday : holiday}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                {dayItems.map((it) => {
                  const staff = it.type === "personal" ? it.ownerName : it.trainerName;
                  // 日をまたぐ予定の2日目より後は、始まりではなく「〜終わり」を出す
                  const continued = !it.allDay && dayKey(startOfDay(new Date(it.scheduledAt))) !== k;
                  const endsHere = !!it.endAt && dayKey(startOfDay(new Date(it.endAt))) === k;
                  const multiDay = spanDayKeys(it).length > 1; // 始まりの日は「16:00〜」（終わりは次の日のマスに出る）
                  return (
                    <span
                      key={`${it.type}-${it.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => { e.stopPropagation(); setSelectedKey(k); setOpenItemKey(`${it.type}-${it.id}`); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setSelectedKey(k); setOpenItemKey(`${it.type}-${it.id}`); } }}
                      className={cn(
                        "block min-w-0 leading-tight px-1 py-0.5 rounded-sm cursor-pointer hover:brightness-95 active:brightness-90",
                        it.status === "cancelled" ? "bg-gray-100 text-gray-400 line-through" :
                        it.status === "cancelled_same_day" ? "bg-amber-100 text-amber-700" :
                        it.type === "personal" ? COLOR_MAP[it.color ?? "blue"].chip :
                        it.type === "trial" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                      )}
                    >
                      {/* 時刻は「17:00-18:00」を1行で（サイボウズと同じく終わりも出す） */}
                      <span className="block text-[11px] font-bold tabular-nums leading-tight">
                        {it.allDay
                          ? tt("終日", "All day")
                          : continued
                          ? (endsHere ? `〜${shortTime(it.endAt!)}` : tt("続き", "cont."))
                          : <>
                              <span className="whitespace-nowrap">{shortTime(it.scheduledAt)}</span>
                              {multiDay ? "〜" : it.endAt && <><wbr /><span className="whitespace-nowrap">-{shortTime(it.endAt)}</span></>}
                            </>}
                      </span>
                      {/* 「体験」は時刻のあとに続けると「体／験」と途中で切れるので、いつも自分の1行にする */}
                      {it.type === "trial" && <span className="block text-[11px] font-bold leading-tight whitespace-nowrap">{tt("体験", "Trial")}</span>}
                      <span className="block text-[12px] font-medium [overflow-wrap:anywhere]">{it.customerName}</span>
                      {staff && <span className="block text-[11px] opacity-75 truncate">{staff}</span>}
                    </span>
                  );
                })}
              </div>
              {/* サイボウズと同じく、日のマスのいちばん下の「＋」からその日に予定を入れる（2026-12-07 尚樹） */}
              {addChoices > 0 && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSelectedKey(k); startQuickAdd(k); }}
                  aria-label={tt(`${d.getMonth() + 1}/${d.getDate()} に予定を追加`, `Add on ${d.getMonth() + 1}/${d.getDate()}`)}
                  className="mt-auto self-start w-8 h-8 -ml-1 -mb-1 flex items-center justify-center rounded text-gold-600 hover:bg-gold-50 hover:text-gold-700"
                >
                  <Plus size={17} strokeWidth={3} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      </div>
      </div>

      {/* 予定を押したとき：その1件の詳しい内容（ここから編集・完了・記録もできる） */}
      {openItem && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/30" onClick={() => setOpenItemKey(null)}>
          <div
            className="w-full sm:max-w-lg max-h-[85vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl shadow-lg pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3 bg-white border-b border-[var(--portal-line)]">
              <p className="text-sm font-bold text-gray-900">
                {fullDateStr(openItem.scheduledAt, lang)}
              </p>
              <button type="button" onClick={() => setOpenItemKey(null)} aria-label={tt("閉じる", "Close")}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100">
                <X size={18} />
              </button>
            </div>
            <div className="p-3">
              <LessonCard key={openItemKey} item={openItem} isAdmin={isAdmin} defaultOpen
                currentMemberId={currentMemberId} onEditPersonal={onEditPersonal} onEditLesson={onEditLesson} onDuplicateLesson={onDuplicateLesson} onEditHourly={onEditHourly} />
            </div>
          </div>
        </div>
      )}

      {/* 「＋」を押したとき：何を入れるかを選ぶ（1種類しか無い人は、すぐそのフォームが開く） */}
      {quickAddKey && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/30" onClick={() => setQuickAddKey(null)}>
          <div className="w-full sm:w-72 bg-white rounded-t-2xl sm:rounded-2xl shadow-lg pb-[env(safe-area-inset-bottom)]" onClick={(e) => e.stopPropagation()}>
            <p className="px-4 pt-4 pb-2 text-sm font-bold text-gray-900 border-b border-[var(--portal-line)]">
              {fullDateStr(keyToYmd(quickAddKey) + "T00:00:00+09:00", lang)} {tt("に追加", "— add")}
            </p>
            {onAddLesson && (
              <button type="button" onClick={() => { const ymd = keyToYmd(quickAddKey); setQuickAddKey(null); onAddLesson(ymd); }}
                className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm text-gray-800 hover:bg-gray-50 border-b border-gray-100">
                <Dumbbell size={16} className="text-blue-500" /> {tt("通常レッスン", "Session")}
              </button>
            )}
            {onAddPersonal && (
              <button type="button" onClick={() => { const ymd = keyToYmd(quickAddKey); setQuickAddKey(null); onAddPersonal(ymd); }}
                className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm text-gray-800 hover:bg-gray-50 border-b border-gray-100">
                <CalendarPlus size={16} className="text-green-500" /> {tt("個人予定", "Personal event")}
              </button>
            )}
            {onAddHourly && (
              <button type="button" onClick={() => { const ymd = keyToYmd(quickAddKey); setQuickAddKey(null); onAddHourly(ymd); }}
                className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm text-gray-800 hover:bg-gray-50 border-b border-gray-100">
                <Wallet size={16} className="text-amber-500" /> {tt("業務", "Paid task")}
              </button>
            )}
            <button type="button" onClick={() => setQuickAddKey(null)} className="w-full px-4 py-3 text-sm text-gray-500 hover:bg-gray-50">
              {tt("やめる", "Cancel")}
            </button>
          </div>
        </div>
      )}

      {/* 選択日の詳細 */}
      <div className="mt-5">
        <div className="flex items-center gap-2 px-1 mb-2">
          <span className="text-sm font-bold text-gray-700">
            {selectedKey ? fullDateStr(keyToYmd(selectedKey) + "T00:00:00+09:00", lang) : tt("日付を選択", "Pick a date")}
          </span>
          {selectedKey && (() => {
            const [yy, mm, dd] = keyToYmd(selectedKey).split("-").map(Number);
            const h = holidayName(yy, mm, dd);
            return h ? <span className="text-xs font-semibold text-red-500">{lang === "en" ? HOLIDAY_EN[h] ?? h : h}</span> : null;
          })()}
          {selectedItems.length > 0 && <span className="text-xs text-gray-300">{selectedItems.length}{tt("件", "")}</span>}
          {selectedKey && (onAddPersonal || onAddLesson || onAddHourly) && (
            <div className="relative ml-auto flex-shrink-0">
              <button
                type="button"
                onClick={() => setAddOpen((v) => !v)}
                className="flex items-center gap-1 bg-blue-600 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 hover:bg-blue-700 transition"
              >
                <Plus size={13} /> {tt("この日に追加", "Add to this day")}
              </button>
              {addOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setAddOpen(false)} />
                  <div className="absolute right-0 mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden py-1">
                    {onAddLesson && (
                      <button
                        type="button"
                        onClick={() => { setAddOpen(false); onAddLesson(keyToYmd(selectedKey)); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                      >
                        <Dumbbell size={14} className="text-blue-500" /> {tt("通常レッスン", "Session")}
                      </button>
                    )}
                    {onAddPersonal && (
                      <button
                        type="button"
                        onClick={() => { setAddOpen(false); onAddPersonal(keyToYmd(selectedKey)); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                      >
                        <CalendarPlus size={14} className="text-green-500" /> {tt("個人予定", "Personal event")}
                      </button>
                    )}
                    {onAddHourly && (
                      <button
                        type="button"
                        onClick={() => { setAddOpen(false); onAddHourly(keyToYmd(selectedKey)); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                      >
                        <Wallet size={14} className="text-amber-500" /> {tt("業務", "Paid task")}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        {selectedItems.length === 0 ? (
          <div className="text-center py-10 text-sm text-gray-400">{tt("この日の予定はありません", "Nothing scheduled")}</div>
        ) : (
          <div className="space-y-2">
            {selectedItems.map((it) => (
              <LessonCard key={`${it.type}-${it.id}`} item={it} isAdmin={isAdmin}
                currentMemberId={currentMemberId} onEditPersonal={onEditPersonal} onEditLesson={onEditLesson} onDuplicateLesson={onDuplicateLesson} onEditHourly={onEditHourly} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 個人予定の追加/編集モーダル ─────────────────────────
function PersonalEventModal({
  mode, initial, defaultDate, members, currentMemberId, onClose,
}: {
  mode: "create" | "edit";
  initial?: ScheduleItem;
  defaultDate?: string;
  members: Member[];
  currentMemberId?: string;
  onClose: () => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const router = useRouter();
  const startDateInit = initial ? datePart(initial.scheduledAt) : (defaultDate ?? todayDate());
  const startTimeInit = initial && !initial.allDay ? timePart(initial.scheduledAt) : "10:00";
  const [allDay, setAllDay] = useState(initial?.allDay ?? false);
  // 開始/終了は連動させたいので制御コンポーネントにする
  const [startDate, setStartDate] = useState(startDateInit);
  const [startTime, setStartTime] = useState(startTimeInit);
  const [endDate, setEndDate] = useState(initial?.endAt ? datePart(initial.endAt) : startDateInit);
  const [endTime, setEndTime] = useState(
    initial?.endAt && !initial.allDay ? timePart(initial.endAt) : addOneHour(startTimeInit),
  );

  // 開始日を変えたら終了日も同じ日に合わせる
  function onStartDateChange(v: string) {
    setStartDate(v);
    setEndDate(v);
  }
  // 開始時刻を変えたら終了は同日・1時間後に合わせる
  function onStartTimeChange(v: string) {
    setStartTime(v);
    setEndDate(startDate);
    setEndTime(addOneHour(v));
  }
  const [color, setColor] = useState<EventColor>(initial?.color ?? "blue");
  const [participants, setParticipants] = useState<string[]>(initial?.participantIds ?? []);
  const [notify, setNotify] = useState(initial?.notify ?? true);
  const [isPrivate, setIsPrivate] = useState(initial?.isPrivate ?? false);
  const [memberQuery, setMemberQuery] = useState("");
  const { locked: pending, run } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);

  // ─── 複数日時 / 繰り返し（作成時のみ・排他） ───
  // 登録モード: 単発 / 複数日時 / 繰り返し
  const [multiMode, setMultiMode] = useState<"single" | "multiple" | "recurring">("single");
  // 複数日時: 追加の日時（同じ予定名で別の日時にも入れる）。各 {date, startTime, endTime}
  const [extraSlots, setExtraSlots] = useState<{ date: string; startTime: string; endTime: string }[]>([]);
  // 繰り返し設定
  const [recurrence, setRecurrence] = useState<"daily" | "weekly" | "biweekly" | "monthly">("weekly");
  const [recurUntil, setRecurUntil] = useState("");

  function addExtraSlot() {
    setExtraSlots((prev) => [...prev, { date: startDate, startTime, endTime }]);
  }
  /** カレンダーで日をタップ：その日が入っていなければ同じ時刻で足し、入っていれば外す */
  function toggleExtraDate(date: string) {
    setExtraSlots((prev) => prev.some((x) => x.date === date)
      ? prev.filter((x) => x.date !== date)
      : [...prev, { date, startTime, endTime }].sort((a, b) => a.date.localeCompare(b.date)));
  }
  function removeExtraSlot(idx: number) {
    setExtraSlots((prev) => prev.filter((_, i) => i !== idx));
  }
  function updateExtraSlot(idx: number, patch: Partial<{ date: string; startTime: string; endTime: string }>) {
    setExtraSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  // 送信する全日時を組み立てる（モードごとに排他）
  function buildSlots(): { startDate: string; startTime: string; endDate: string; endTime: string }[] {
    const base = { startDate, startTime, endDate, endTime };
    const slots = [base];
    if (multiMode === "multiple") {
      for (const ex of extraSlots) {
        if (ex.date) slots.push({ startDate: ex.date, startTime: ex.startTime, endDate: ex.date, endTime: ex.endTime });
      }
    } else if (multiMode === "recurring" && recurUntil && recurUntil >= startDate) {
      const dayOffset = Math.max(0, Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400000) || 0);
      let cur = startDate;
      for (let i = 0; i < 300; i++) {
        cur = recurrence === "daily" ? addDaysStr(cur, 1)
          : recurrence === "weekly" ? addDaysStr(cur, 7)
          : recurrence === "biweekly" ? addDaysStr(cur, 14)
          : addMonthsStr(cur, 1);
        if (cur > recurUntil) break;
        slots.push({ startDate: cur, startTime, endDate: addDaysStr(cur, dayOffset), endTime });
      }
    }
    return slots;
  }

  // 誰の予定か（他の人のスケジュールにも入れられる）。その人は「参加者」候補から外す
  const [ownerId, setOwnerId] = useState<string>(initial?.ownerId ?? currentMemberId ?? "");
  function changeOwner(id: string) {
    setOwnerId(id);
    setParticipants((prev) => prev.filter((p) => p !== id));
  }
  const selectableMembers = members.filter((m) => m.id !== ownerId);
  const toggleParticipant = (id: string) =>
    setParticipants((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  const filteredMembers = selectableMembers.filter(
    (m) => !memberQuery.trim() || m.name.includes(memberQuery.trim()),
  );

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      try {
        if (mode === "edit" && initial) {
          assertActionOk(await updatePersonalEventAction(initial.id, fd));
        } else {
          // 作成時は複数日時（基準＋繰り返し＋追加）をまとめて作成
          fd.set("slots", JSON.stringify(buildSlots()));
          assertActionOk(await createPersonalEventsAction(fd));
        }
        router.refresh();
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : tt("保存に失敗しました", "Couldn't save"));
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-md md:rounded-3xl rounded-t-3xl shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <p className="text-base font-bold text-gray-900">{mode === "edit" ? tt("予定を編集", "Edit event") : tt("予定を追加", "Add event")}</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1"><X size={20} /></button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          {/* タイトル */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("タイトル", "Title")} <span className="text-red-400">*</span></label>
            <input name="title" defaultValue={initial?.customerName ?? ""} required
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={tt("例: 面談、外出、私用", "e.g. Meeting, out, personal")} />
          </div>

          {/* 誰の予定か。自分以外を選ぶと、その人のスケジュールに入る（LINEでも知らせる） */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("誰の予定", "Whose event")}</label>
            <select name="ownerId" value={ownerId} onChange={(e) => changeOwner(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              {currentMemberId && <option value={currentMemberId}>{tt("自分", "Me")}</option>}
              {members.filter((m) => m.id !== currentMemberId).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            {ownerId && ownerId !== currentMemberId && (
              <p className="text-[11px] text-blue-600 mt-1">
                {tt(`${members.find((m) => m.id === ownerId)?.name ?? ""}さんのスケジュールに入ります。あとで直せるのは、本人・あなた・管理者です。`, `Goes on ${members.find((m) => m.id === ownerId)?.name ?? ""}'s schedule. They, you and admins can edit it later.`)}
              </p>
            )}
          </div>

          {/* 終日 */}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300" />
            {tt("終日", "All day")}
          </label>

          {/* 開始 */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("開始", "Start")}</label>
            <div className="flex gap-2">
              <input type="date" name="startDate" value={startDate} onChange={(e) => onStartDateChange(e.target.value)} required
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              {!allDay && (
                <TimeSelect name="startTime" value={startTime} onChange={onStartTimeChange} className="py-2.5" />
              )}
            </div>
          </div>

          {/* 終了 */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("終了", "End")} <span className="text-gray-300 font-normal">{tt("（任意）", "(optional)")}</span></label>
            <div className="flex gap-2">
              <input type="date" name="endDate" value={endDate} onChange={(e) => setEndDate(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              {!allDay && (
                <TimeSelect name="endTime" value={endTime} onChange={setEndTime} className="py-2.5" />
              )}
            </div>
          </div>

          {/* 登録方法（作成時のみ・単発／複数日時／繰り返しは排他） */}
          {mode === "create" && (
            <div className="space-y-3">
              <div className={tabsWrap}>
                {([["single", tt("単発", "Once")], ["multiple", tt("複数日時", "Multiple dates")], ["recurring", tt("繰り返し", "Repeat")]] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMultiMode(key)}
                    className={tabButton(multiMode === key, "sm")}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* 複数日時 */}
              {multiMode === "multiple" && (
                <div className="rounded-xl border border-gray-200 p-3 bg-gray-50/60">
                  <p className="text-[11px] text-gray-500 mb-2 leading-relaxed">
                    {tt(`カレンダーで日をタップすると、同じ予定を${allDay ? "その日" : `同じ時刻（${startTime}〜${endTime}）`}にも登録します。もう一度タップすると外れます。`,
                        `Tap days on the calendar to add the same event${allDay ? "" : ` at the same time (${startTime}–${endTime})`}. Tap again to remove.`)}
                  </p>
                  <MultiDateCalendar
                    key={startDate.slice(0, 7) || "none"}
                    baseDate={startDate}
                    selected={extraSlots.map((x) => x.date).filter(Boolean)}
                    onToggle={toggleExtraDate}
                    lang={lang}
                    disabled={!startDate}
                  />
                  <p className="text-xs font-semibold text-gray-700 mt-2.5 mb-2">
                    {tt(`登録する件数：${1 + extraSlots.filter((x) => x.date).length}件（最初の日を含む）`, `Events to add: ${1 + extraSlots.filter((x) => x.date).length} (including the first date)`)}
                  </p>
                  {extraSlots.map((s, i) => (
                    <div key={i} className="flex flex-wrap gap-2 mb-2 items-center">
                      <input type="date" value={s.date} onChange={(e) => updateExtraSlot(i, { date: e.target.value })}
                        className="flex-1 min-w-[9rem] px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                      {!allDay && (
                        <span className="inline-flex items-center gap-1">
                          <TimeSelect value={s.startTime} onChange={(v) => updateExtraSlot(i, { startTime: v, endTime: addOneHour(v) })} />
                          <span className="text-gray-400 text-xs">〜</span>
                          <TimeSelect value={s.endTime} onChange={(v) => updateExtraSlot(i, { endTime: v })} />
                        </span>
                      )}
                      <button type="button" onClick={() => removeExtraSlot(i)} className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg flex-shrink-0"><X size={15} /></button>
                    </div>
                  ))}
                  <button type="button" onClick={addExtraSlot}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg px-2.5 py-1.5 transition">
                    <Plus size={14} /> {tt("日時を1件ずつ追加", "Add one date")}
                  </button>
                </div>
              )}

              {/* 繰り返し */}
              {multiMode === "recurring" && (
                <div className="rounded-xl border border-gray-200 p-3 bg-gray-50/60">
                  <div className="flex gap-2">
                    <select
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as typeof recurrence)}
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="daily">{tt("毎日", "Daily")}</option>
                      <option value="weekly">{tt("毎週", "Weekly")}</option>
                      <option value="biweekly">{tt("隔週", "Every 2 weeks")}</option>
                      <option value="monthly">{tt("毎月", "Monthly")}</option>
                    </select>
                    <input
                      type="date"
                      value={recurUntil}
                      min={startDate}
                      onChange={(e) => setRecurUntil(e.target.value)}
                      placeholder={tt("終了日", "End date")}
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    {recurUntil ? tt("開始日から終了日まで、同じ時間で繰り返し作成します。", "Repeats at the same time from the start date to the end date.") : tt("繰り返しの終了日を選んでください。", "Pick an end date for the repeat.")}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 場所 */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("場所", "Location")}</label>
            <input name="location" defaultValue={initial?.location ?? ""}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          {/* 参加者（担当者マスタから複数選択） */}
          <div>
            <input type="hidden" name="participantIds" value={JSON.stringify(participants)} />
            <label className="text-xs font-semibold text-gray-500 mb-1 block">
              {tt("参加者", "Participants")} <span className="text-gray-300 font-normal">{tt("（任意）", "(optional)")}</span>
            </label>
            {participants.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {participants.map((id) => {
                  const m = members.find((mm) => mm.id === id);
                  return (
                    <button key={id} type="button" onClick={() => toggleParticipant(id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-full pl-2.5 pr-1.5 py-1 hover:bg-blue-100 transition">
                      {m?.name ?? tt("不明", "Unknown")}
                      <X size={12} />
                    </button>
                  );
                })}
              </div>
            )}
            <input
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              autoComplete="off" placeholder={tt("担当者を検索して追加...", "Search staff to add...")}
              className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-1.5"
            />
            <div className="max-h-36 overflow-y-auto rounded-xl border border-gray-100 divide-y divide-gray-50">
              {filteredMembers.length === 0 ? (
                <p className="text-xs text-gray-400 px-3 py-2">{tt("該当する担当者がいません", "No matching staff")}</p>
              ) : (
                filteredMembers.map((m) => {
                  const selected = participants.includes(m.id);
                  return (
                    <button key={m.id} type="button" onClick={() => toggleParticipant(m.id)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-gray-50 transition">
                      <span className={cn(
                        "w-4 h-4 rounded border flex items-center justify-center flex-shrink-0",
                        selected ? "bg-blue-600 border-blue-600" : "border-gray-300",
                      )}>
                        {selected && <CheckCircle size={12} className="text-white" />}
                      </span>
                      <span className="text-sm text-gray-700">{m.name}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* LINE通知の有無 */}
          <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5">
            <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" name="notify" checked={notify} onChange={(e) => setNotify(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300" />
              <span className="font-medium">{tt("相手にLINEで通知する", "Notify them on LINE")}</span>
            </label>
            <p className="text-[11px] text-gray-400 mt-1 ml-6">{tt("参加者と、他の人の予定ならその本人に送ります。オフにすると、追加・変更・削除のLINE通知を送りません。", "Sends to participants, and to the owner if it's someone else's event. Off = no LINE messages for add/change/delete.")}</p>
          </div>

          {/* 非公開 */}
          <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5">
            <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" name="isPrivate" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300" />
              <span className="font-medium">{tt("非公開にする", "Make private")}</span>
            </label>
            <p className="text-[11px] text-gray-400 mt-1 ml-6">{tt("オンにすると、自分と参加者以外のスケジュールには表示されません。", "Only you and participants will see it.")}</p>
          </div>

          {/* メモ */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("メモ", "Memo")}</label>
            <textarea name="memo" defaultValue={initial?.note ?? ""} rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>

          {/* 色 */}
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1.5 block">{tt("予定の種類（色）", "Type (colour)")}</label>
            <input type="hidden" name="color" value={color} />
            <div className="grid grid-cols-2 gap-1.5">
              {EVENT_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c}
                  className={cn(
                    "flex items-center gap-2 px-2.5 py-2 border text-left text-xs transition",
                    color === c ? "border-navy-900 bg-gold-50 font-bold text-gray-900" : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  )}>
                  <span className={cn("w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center", COLOR_MAP[c].swatch)}>
                    {color === c && <CheckCircle size={11} className="text-white" />}
                  </span>
                  <span className="min-w-0 leading-tight">{tt(...EVENT_COLOR_NAME[c])}</span>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition">
              {tt("キャンセル", "Cancel")}
            </button>
            <button type="submit" disabled={pending}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50">
              {pending ? <Spinner size={14} /> : null} {pending ? tt("保存中…", "Saving…") : tt("保存", "Save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** ISO文字列を n 日ずらす（複製の初期日時に使う） */
function plusDaysIso(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
}

// ─── 通常レッスンの追加モーダル（既存の LessonForm を再利用） ───
function LessonModal({
  customers, members, sessionPasses, customerPlans, lessons, rentalGyms, stores, fctStores, avenirStores, venueFees, isAdmin, defaultDate, editLesson, duplicateLesson, onClose,
}: {
  customers: Customer[];
  members: Member[];
  sessionPasses: SessionPass[];
  customerPlans: CustomerPlanRecord[];
  lessons: Lesson[];
  rentalGyms: RentalGym[];
  fctStores: FctStore[];
  avenirStores: AvenirStore[];
  stores: Store[];
  venueFees?: CustomerVenueFee[];
  isAdmin?: boolean;
  defaultDate?: string;
  editLesson?: Lesson;        // 指定時は編集モード
  duplicateLesson?: Lesson;   // 指定時は「同じ内容で新規作成」
  onClose: () => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const router = useRouter();
  const close = () => { router.refresh(); onClose(); };
  const isEdit = !!editLesson;
  // 複製は「同じ内容の新しいレッスン」。日時は1週間後の同じ時刻を初期値にする（毎週の人が多いため）
  // 備考（＝その回の記録）は写さない（2026-11-22 尚樹「俺だけ前のやつが残ったまま」）。
  // 写すと、新しい回に前回の記録が入り、ボタンが「記録を書き直す」になって今日の記録が書きにくくなる
  const duplicated: Partial<Lesson> | undefined = duplicateLesson && {
    ...duplicateLesson,
    id: undefined,
    status: "scheduled",
    note: undefined,
    scheduledAt: plusDaysIso(duplicateLesson.scheduledAt, 7),
    endAt: duplicateLesson.endAt ? plusDaysIso(duplicateLesson.endAt, 7) : undefined,
  };
  const defaultValues = editLesson ?? duplicated ?? (defaultDate ? { scheduledAt: `${defaultDate}T10:00:00+09:00` } : undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-md md:rounded-3xl rounded-t-3xl shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <p className="text-base font-bold text-gray-900">{isEdit ? tt("通常レッスンを編集", "Edit session") : duplicateLesson ? tt("通常レッスンを複製", "Duplicate session") : tt("通常レッスンを追加", "Add session")}</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1"><X size={20} /></button>
        </div>
        <div className="p-5">
          <LessonForm
            isAdmin={isAdmin}
            venueFees={venueFees}
            customers={customers}
            members={members}
            sessionPasses={sessionPasses}
            customerPlans={customerPlans}
            allLessons={lessons}
            rentalGyms={rentalGyms}
            fctStores={fctStores} avenirStores={avenirStores}
            stores={stores}
            defaultValues={defaultValues}
            onClose={close}
            action={isEdit ? updateLessonAction.bind(null, editLesson!.id) : createLessonAction}
            multiAction={isEdit ? undefined : createLessonsAction}
            onDelete={isEdit ? async () => { assertActionOk(await deleteLessonAction(editLesson!.id)); } : undefined}
            submitLabel={isEdit ? tt("保存する", "Save") : tt("追加する", "Add")}
          />
        </div>
      </div>
    </div>
  );
}

// ─── 業務の追加/編集モーダル（管理者のみ） ─────────────
function HourlyTaskModal({
  members, defaultDate, editTask, onClose,
}: {
  members: Member[];
  defaultDate?: string;
  editTask?: HourlyTask; // 指定時は編集モード
  onClose: () => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const router = useRouter();
  const isEdit = !!editTask;
  const startDateInit = editTask ? datePart(editTask.scheduledAt) : (defaultDate ?? todayDate());
  const startTimeInit = editTask ? timePart(editTask.scheduledAt) : "10:00";
  const [startDate, setStartDate] = useState(startDateInit);
  const [startTime, setStartTime] = useState(startTimeInit);
  const [endDate, setEndDate] = useState(editTask ? datePart(editTask.endAt) : startDateInit);
  const [endTime, setEndTime] = useState(editTask ? timePart(editTask.endAt) : addOneHour(startTimeInit));
  const [status, setStatus] = useState(editTask?.status ?? "scheduled");
  const { locked: pending, run } = useSubmitLock();
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);

  function onStartDateChange(v: string) {
    setStartDate(v);
    setEndDate(v);
  }
  function onStartTimeChange(v: string) {
    setStartTime(v);
    setEndTime(addOneHour(v));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    await run(async () => {
      try {
        if (isEdit && editTask) {
          assertActionOk(await updateHourlyTaskAction(editTask.id, fd));
        } else {
          assertActionOk(await createHourlyTaskAction(fd));
        }
        router.refresh();
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : tt("保存に失敗しました", "Couldn't save"));
      }
    });
  }

  async function handleDelete() {
    if (!editTask || deleting) return;
    if (!confirm(tt("この業務を削除しますか？", "Delete this work shift?"))) return;
    runDelete(async () => {
      try {
        assertActionOk(await deleteHourlyTaskAction(editTask.id));
        router.refresh();
        onClose();
      } catch (e) {
        alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Couldn't delete"));
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white w-full md:max-w-md md:rounded-3xl rounded-t-3xl shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <p className="text-base font-bold text-gray-900">{isEdit ? tt("業務を編集", "Edit work shift") : tt("業務を追加", "Add work shift")}</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1"><X size={20} /></button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("担当者", "Staff")} <span className="text-red-400">*</span></label>
            <select name="memberId" defaultValue={editTask?.memberId ?? ""} required
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="" disabled>{tt("選択してください", "Select")}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("業務内容", "Task")} <span className="text-red-400">*</span></label>
            <input name="title" defaultValue={editTask?.title ?? ""} required
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={tt("例: 事務作業、SNS運用", "e.g. Admin work, social media")} />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("開始", "Start")}</label>
            <div className="flex gap-2">
              <input type="date" name="startDate" value={startDate} onChange={(e) => onStartDateChange(e.target.value)} required
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <TimeSelect name="startTime" value={startTime} onChange={onStartTimeChange} required className="py-2.5" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("終了", "End")}</label>
            <div className="flex gap-2">
              <input type="date" name="endDate" value={endDate} onChange={(e) => setEndDate(e.target.value)} required
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <TimeSelect name="endTime" value={endTime} onChange={setEndTime} required className="py-2.5" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("時給（円）", "Hourly rate (¥)")} <span className="text-red-400">*</span></label>
            <input type="number" name="hourlyRate" min="0" step="1" defaultValue={editTask?.hourlyRate ?? ""} required
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("場所", "Location")} <span className="text-gray-300 font-normal">{tt("（任意）", "(optional)")}</span></label>
            <input name="location" defaultValue={editTask?.location ?? ""}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          {isEdit && (
            <div>
              <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("ステータス", "Status")}</label>
              <select name="status" value={status} onChange={(e) => setStatus(e.target.value as HourlyTask["status"])}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="scheduled">{tt("予定", "Scheduled")}</option>
                <option value="completed">{tt("完了", "Done")}</option>
                <option value="cancelled">{tt("キャンセル", "Cancelled")}</option>
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">{tt("メモ", "Note")} <span className="text-gray-300 font-normal">{tt("（任意）", "(optional)")}</span></label>
            <textarea name="note" defaultValue={editTask?.note ?? ""} rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition">
              {tt("キャンセル", "Cancel")}
            </button>
            <button type="submit" disabled={pending}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50">
              {pending ? <Spinner size={14} /> : null} {pending ? tt("保存中…", "Saving…") : tt("保存", "Save")}
            </button>
          </div>
          {isEdit && (
            <button type="button" onClick={handleDelete} disabled={deleting}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl py-2.5 transition disabled:opacity-50">
              {deleting ? <Spinner size={13} /> : <Trash2 size={13} />} {deleting ? tt("削除中…", "Deleting…") : tt("この業務を削除", "Delete this work shift")}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

// ─── 時間軸（縦タイムライン・Outlook風） ─────────────────
function TimelineView({
  items, isAdmin, currentMemberId, onEditPersonal, onEditLesson, onDuplicateLesson, onEditHourly, onAddPersonal, onAddLesson, onAddHourly,
}: {
  items: ScheduleItem[];
  isAdmin?: boolean;
  currentMemberId?: string;
  onEditPersonal?: (item: ScheduleItem) => void;
  onEditLesson?: (lessonId: string) => void;
  onDuplicateLesson?: (lessonId: string) => void;
  onEditHourly?: (hourlyId: string) => void;
  onAddPersonal?: (ymd: string) => void;
  onAddLesson?: (ymd: string) => void;
  onAddHourly?: (ymd: string) => void;
}) {
  const lang = useLang();
  const tt = ttOf(lang);
  const router = useRouter();
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [addOpen, setAddOpen] = useState(false);
  const HOUR_PX = 56;

  const key = dayKey(day);
  const dayItems = useMemo(
    () => items.filter((it) => it.status !== "cancelled" && spanDayKeys(it).includes(key)),
    [items, key],
  );
  const allDayItems = dayItems.filter((it) => it.type === "personal" && it.allDay);
  const timed = dayItems.filter((it) => !(it.type === "personal" && it.allDay));

  // 各予定の開始/終了分を求める（終了が無いものは60分）
  const blocks = useMemo(() => {
    const arr = timed.map((it) => {
      // 日をまたぐ予定は、前の日から続くなら0時から、次の日へ続くなら24時まで描く
      const keys = spanDayKeys(it);
      const fromPrev = keys[0] !== key;
      const toNext = keys[keys.length - 1] !== key;
      const start = fromPrev ? 0 : jstMinutes(it.scheduledAt);
      let end = toNext ? 24 * 60 : it.endAt ? jstMinutes(it.endAt) : start + 60;
      if (end <= start) end = fromPrev ? Math.max(end, 30) : start + 60;
      end = Math.min(end, 24 * 60);
      return { it, start, end, col: 0, cols: 1 };
    }).sort((a, b) => a.start - b.start || a.end - b.end);

    // 重なりをクラスタ化して横並びの列を割り当て
    let i = 0;
    while (i < arr.length) {
      let j = i, clusterEnd = arr[i].end;
      while (j + 1 < arr.length && arr[j + 1].start < clusterEnd) {
        j++; clusterEnd = Math.max(clusterEnd, arr[j].end);
      }
      const cluster = arr.slice(i, j + 1);
      const colEnds: number[] = [];
      for (const b of cluster) {
        let placed = false;
        for (let c = 0; c < colEnds.length; c++) {
          if (b.start >= colEnds[c]) { b.col = c; colEnds[c] = b.end; placed = true; break; }
        }
        if (!placed) { b.col = colEnds.length; colEnds.push(b.end); }
      }
      for (const b of cluster) b.cols = colEnds.length;
      i = j + 1;
    }
    return arr;
  }, [timed, key]);

  // 表示する時間帯（既定7-21時、予定に合わせて拡張）
  const { startHour, endHour } = useMemo(() => {
    let sh = 7, eh = 21;
    for (const b of blocks) {
      sh = Math.min(sh, Math.floor(b.start / 60));
      eh = Math.max(eh, Math.ceil(b.end / 60));
    }
    return { startHour: Math.max(0, sh), endHour: Math.min(24, Math.max(eh, sh + 1)) };
  }, [blocks]);

  const axisStart = startHour * 60;
  const totalMin = (endHour - startHour) * 60;
  const pxPerMin = HOUR_PX / 60;
  const todayKey = dayKey(startOfDay(new Date()));

  return (
    <div>
      {/* 日ナビ */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))}
          className="w-9 h-9 flex items-center justify-center rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition" aria-label={tt("前の日", "Previous day")}>
          <ChevronLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-gray-900">{fullDateStr(day.toISOString(), lang)}</h2>
          <button onClick={() => setDay(startOfDay(new Date()))}
            className="text-xs font-medium text-blue-600 px-2 py-1 rounded-lg hover:bg-blue-50 transition">{tt("今日", "Today")}</button>
        </div>
        <button onClick={() => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))}
          className="w-9 h-9 flex items-center justify-center rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition" aria-label={tt("次の日", "Next day")}>
          <ChevronRight size={18} />
        </button>
      </div>

      {/* この日に追加 */}
      {(onAddPersonal || onAddLesson || onAddHourly) && (
        <div className="relative mb-3 flex justify-end">
          <button type="button" onClick={() => setAddOpen((v) => !v)}
            className="flex items-center gap-1 bg-blue-600 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 hover:bg-blue-700 transition">
            <Plus size={13} /> {tt("この日に追加", "Add to this day")}
          </button>
          {addOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setAddOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden py-1">
                {onAddLesson && (
                  <button type="button" onClick={() => { setAddOpen(false); onAddLesson(keyToYmd(key)); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition">
                    <Dumbbell size={14} className="text-blue-500" /> {tt("通常レッスン", "Session")}
                  </button>
                )}
                {onAddPersonal && (
                  <button type="button" onClick={() => { setAddOpen(false); onAddPersonal(keyToYmd(key)); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition">
                    <CalendarPlus size={14} className="text-green-500" /> {tt("個人予定", "Personal event")}
                  </button>
                )}
                {onAddHourly && (
                  <button type="button" onClick={() => { setAddOpen(false); onAddHourly(keyToYmd(key)); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition">
                    <Wallet size={14} className="text-amber-500" /> {tt("業務", "Paid task")}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* 終日 */}
      {allDayItems.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {allDayItems.map((it) => (
            <button key={`${it.type}-${it.id}`} onClick={() => onEditPersonal?.(it)}
              className={cn("text-xs font-medium px-2 py-1 rounded-lg", COLOR_MAP[it.color ?? "blue"].chip)}>
              {tt("終日", "All day")}{tt("・", " · ")}{it.customerName}
            </button>
          ))}
        </div>
      )}

      {/* タイムライン */}
      <div className="relative border border-gray-200 rounded-xl overflow-hidden bg-white" style={{ height: totalMin * pxPerMin }}>
        {/* 時刻グリッド */}
        {Array.from({ length: endHour - startHour + 1 }, (_, idx) => startHour + idx).map((h) => (
          <div key={h} className="absolute left-0 right-0 border-t border-gray-100 flex" style={{ top: (h * 60 - axisStart) * pxPerMin }}>
            <span className="text-[10px] text-gray-400 w-11 flex-shrink-0 -mt-1.5 pl-1">{pad2(h)}:00</span>
          </div>
        ))}
        {/* 現在時刻ライン */}
        {key === todayKey && (() => {
          const now = jstMinutes(new Date().toISOString());
          if (now < axisStart || now > axisStart + totalMin) return null;
          return <div className="absolute left-11 right-0 h-px bg-red-400 z-10" style={{ top: (now - axisStart) * pxPerMin }} />;
        })()}

        {/* 予定ブロック（時刻ラベルぶん左を空ける内側コンテナ） */}
        <div className="absolute top-0 bottom-0" style={{ left: "2.75rem", right: "4px" }}>
          {blocks.map((b) => {
            const it = b.it;
            const isPersonal = it.type === "personal";
            const isTrial = it.type === "trial";
            const widthPct = 100 / b.cols;
            const cls = isPersonal ? COLOR_MAP[it.color ?? "blue"].chip
              : isTrial ? "bg-purple-100 text-purple-700"
              : it.type === "hourly" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700";
            const onClick = () => {
              if (isPersonal) onEditPersonal?.(it);
              else if (it.type === "regular" && onEditLesson) onEditLesson(it.id);
              else if (it.type === "hourly" && onEditHourly) onEditHourly(it.id);
              else router.push(`/schedule/${it.id}`);
            };
            return (
              <button
                key={`${it.type}-${it.id}`}
                onClick={onClick}
                className={cn("absolute rounded-lg px-2 py-1 text-left overflow-hidden border border-white/60 shadow-sm", cls)}
                style={{
                  top: (b.start - axisStart) * pxPerMin + 1,
                  height: Math.max((b.end - b.start) * pxPerMin - 2, 20),
                  left: `${b.col * widthPct}%`,
                  width: `calc(${widthPct}% - 3px)`,
                }}
              >
                <p className="text-[11px] font-bold leading-tight truncate">{timeStr(it.scheduledAt)}{it.endAt ? `–${timeStr(it.endAt)}` : ""}</p>
                <p className="text-[11px] leading-tight truncate">{it.customerName}</p>
              </button>
            );
          })}
        </div>

        {timed.length === 0 && allDayItems.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">{tt("この日の予定はありません", "Nothing scheduled")}</div>
        )}
      </div>
    </div>
  );
}

// 担当者の絞り込みの特別な値（members.id と混ざらない固定の文字）
const TEAM_ENGLISH = "team:english";
const SALES_PREFIX = "sales:";

// ─── メイン ───────────────────────────────────────────
export function ScheduleClient({
  items, memberName, isAdmin = false, currentMemberId, initialMember, members = [],
  customers = [], sessionPasses = [], customerPlans = [], lessons = [], rentalGyms = [], stores = [], fctStores = [], avenirStores = [], venueFees = [], hourlyTasks = [],
  loadedSince, firstTrials,
}: {
  items: ScheduleItem[];
  memberName: string;
  isAdmin?: boolean;
  currentMemberId?: string;
  /** 誰の予定で開くか。"all" で全員ぶん。ダッシュボードから「今日の内訳」を見にくるときに使う */
  initialMember?: string;
  members?: Member[];
  customers?: Customer[];
  sessionPasses?: SessionPass[];
  customerPlans?: CustomerPlanRecord[];
  lessons?: Lesson[];
  rentalGyms?: RentalGym[];
  fctStores?: FctStore[];
  avenirStores?: AvenirStore[];
  venueFees?: CustomerVenueFee[];
  stores?: Store[];
  hourlyTasks?: HourlyTask[];
  /** どの日から読み込んでいるか（YYYY-MM-DD）。これより前は「さらに前を読み込む」で広げる */
  loadedSince?: string;
  /** お客さまごとの最初の体験（引き継ぎ用。読み込んだ期間より前の体験も入っている） */
  firstTrials?: Record<string, HandoverTrial>;
}) {
  const lang = useLang();
  const tt = ttOf(lang);

  // 開いたときは全体を見渡せるカレンダーから始める
  const [view, setView] = useState<"list" | "calendar" | "timeline">("calendar");
  // カレンダーで表示している月。レッスン件数サマリーもこの月に合わせる
  const [monthCursor, setMonthCursor] = useState(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), 1);
  });
  // カレンダーの見出しと同じ基準（端末の暦）で月を決める
  const summaryMonth = `${monthCursor.getFullYear()}-${pad2(monthCursor.getMonth() + 1)}`;
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  // 担当者で絞り込み（"all" = 全員）。初期は自分の予定。全員が全員分を閲覧可。
  const [filterMember, setFilterMember] = useState<string>(initialMember || currentMemberId || "all");
  // 店舗で絞り込み（"all" = すべて）。その店舗でのレッスン予定一覧。
  const [filterStore, setFilterStore] = useState<string>("all");
  // 顧客で絞り込み（"all" = すべて）。その顧客のレッスン予定一覧。
  const [filterCustomer, setFilterCustomer] = useState<string>("all");
  // 立場で絞り込み。既定は自分が動く予定だけ（担当営業の回まで出すと、
  // 自分のスケジュールとして見たときに混ざって分かりにくいため）。
  const [filterRole, setFilterRole] = useState<"all" | "trainer" | "sales">("trainer");
  // 個人予定の追加/編集モーダル
  const [modal, setModal] = useState<{ mode: "create" | "edit"; initial?: ScheduleItem; defaultDate?: string } | null>(null);
  // 通常レッスンの追加モーダル（defaultDate を持つときはその日付で開く）
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [lessonDate, setLessonDate] = useState<string | undefined>(undefined);
  // 通常レッスンの編集モーダル（スケジュールからその場で編集）
  const [editLesson, setEditLesson] = useState<Lesson | null>(null);
  const openLesson = (defaultDate?: string) => { setEditLesson(null); setDuplicateLesson(null); setLessonDate(defaultDate); setLessonModalOpen(true); };
  const openEditLesson = (lessonId: string) => {
    const l = lessons.find((x) => x.id === lessonId);
    if (l) { setDuplicateLesson(null); setEditLesson(l); setLessonDate(undefined); setLessonModalOpen(true); }
  };
  // 同じ内容で新しいレッスンを作る（会場・コース・担当はそのまま、日時だけ変える）
  const [duplicateLesson, setDuplicateLesson] = useState<Lesson | null>(null);
  const openDuplicateLesson = (lessonId: string) => {
    const l = lessons.find((x) => x.id === lessonId);
    if (l) { setEditLesson(null); setDuplicateLesson(l); setLessonDate(undefined); setLessonModalOpen(true); }
  };
  // 業務の追加/編集モーダル（管理者のみ）
  const [hourlyModalOpen, setHourlyModalOpen] = useState(false);
  const [hourlyDate, setHourlyDate] = useState<string | undefined>(undefined);
  const [editHourlyTask, setEditHourlyTask] = useState<HourlyTask | null>(null);
  const openHourly = (defaultDate?: string) => { setEditHourlyTask(null); setHourlyDate(defaultDate); setHourlyModalOpen(true); };
  const openEditHourly = (hourlyId: string) => {
    const h = hourlyTasks.find((x) => x.id === hourlyId);
    if (h) { setEditHourlyTask(h); setHourlyDate(undefined); setHourlyModalOpen(true); }
  };
  // 追加メニュー（レッスン / 個人予定 / 業務）の開閉
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const canAddLesson = customers.length > 0;

  // 絞り込み後のアイテム（"all" は全件）。個人予定は作成者で絞り込む。
  // 引き継ぎ用に、お客さまごとの予定を時系列で持っておく。
  // 必ず絞り込む前の items から作ること。絞り込んだあとだと、
  // 他のトレーナーが担当した回が消えて引き継ぎにならない。
  const byCustomer = useMemo(() => {
    const m = new Map<string, ScheduleItem[]>();
    for (const it of items) {
      if (!it.customerId) continue;
      const a = m.get(it.customerId);
      if (a) a.push(it); else m.set(it.customerId, [it]);
    }
    for (const a of m.values()) a.sort((x, y) => x.scheduledAt.localeCompare(y.scheduledAt));
    return m;
  }, [items]);

  // グローバルチーム（担当者マスタの「グローバルチーム」。DBの値は team = 'english'。2026-12-18〜 サムがまとめるチームを一覧で見る）
  const englishTeamIds = useMemo(() => members.filter((m) => m.team === "english").map((m) => m.id), [members]);
  // 予定に営業担当として出てくる人
  const salesIdSet = useMemo(() => new Set(items.map((it) => it.salesId).filter((x): x is string => !!x)), [items]);
  // 「○○さんのお客さま」の近道は、役割に「営業」がある人だけ（選ぶ所を増やしすぎない。2026-12-19 尚樹）。
  // トレーナーが体験の営業担当になった分は、担当者を選んだあとの「営業のお客さま」で見る
  const salesMembers = useMemo(() => members.filter((m) => (m.role ?? "").includes("営業")), [members]);
  const isTeamFilter = filterMember === TEAM_ENGLISH;

  const visibleItems = useMemo(() => {
    // グローバルチーム：チームのだれかが教える・参加する予定（体験は営業担当として同席する回も）
    const inTeam = (id?: string | null) => !!id && englishTeamIds.includes(id);
    const asTeam = (it: ScheduleItem) =>
      inTeam(it.trainerId) || inTeam(it.ownerId) || !!it.participantIds?.some((p) => inTeam(p)) ||
      (it.type === "trial" && inTeam(it.salesId));
    // 絞り込んでいる担当者が「自分が動く予定」か「担当営業として見るだけ」かを見分ける。
    //
    // 体験レッスンは営業担当も同席するので、自分の予定として扱う。
    // 通常レッスンの担当営業は、教えるのは別の人なので「営業のお客さま」側にする。
    const asTrainer = (it: ScheduleItem) =>
      it.trainerId === filterMember || it.ownerId === filterMember ||
      !!it.participantIds?.includes(filterMember) ||
      (it.type === "trial" && it.salesId === filterMember);
    const asSalesOnly = (it: ScheduleItem) =>
      it.salesId === filterMember && !asTrainer(it);

    return items
      .filter((it) => {
        const memberOk = filterMember === "all"
          ? true
          : filterMember === TEAM_ENGLISH ? asTeam(it)
          : filterRole === "trainer" ? asTrainer(it)
          : filterRole === "sales"   ? asSalesOnly(it)
          : asTrainer(it) || it.salesId === filterMember;
        const storeOk = filterStore === "all" || it.storeId === filterStore;
        const customerOk = filterCustomer === "all" || it.customerId === filterCustomer;
        return memberOk && storeOk && customerOk;
      })
      // 「自分は教えないが担当営業の回」に目印を付ける
      .map((it) => (filterMember !== "all" && filterMember !== TEAM_ENGLISH && asSalesOnly(it) ? { ...it, salesOnly: true } : it))
      // 引き継ぎを付ける。元になる履歴は絞り込み前の全部から作る
      .map((it) => (it.type === "regular" ? { ...it, handover: handoverOf(it, byCustomer, firstTrials) } : it));
  }, [items, filterMember, filterRole, filterStore, filterCustomer, byCustomer, firstTrials, englishTeamIds]);

  // 読み込んでいる期間より前を見たいとき（3か月ずつ広げる）
  const earlierHref = (() => {
    if (!loadedSince) return null;
    const [y, m] = loadedSince.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 - 3, 1));
    return `/schedule?since=${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
  })();
  const loadedSinceLabel = loadedSince ? tt(`${Number(loadedSince.slice(0, 4))}年${Number(loadedSince.slice(5, 7))}月`, `${Number(loadedSince.slice(5, 7))}/${Number(loadedSince.slice(0, 4))}`) : "";
  const cursorBeforeLoaded = !!loadedSince && summaryMonth < loadedSince.slice(0, 7);
  const earlierNotice = earlierHref ? (
    <div className="flex flex-wrap items-center gap-2 border border-amber-300 bg-amber-50 px-3 py-2 mb-3 text-xs text-amber-900">
      <span>{tt(`表示を速くするため、${loadedSinceLabel}より前は読み込んでいません。`, `To keep things fast, nothing before ${loadedSinceLabel} is loaded.`)}</span>
      <Link href={earlierHref} className="font-bold underline underline-offset-2">{tt("さらに前を読み込む", "Load earlier")}</Link>
    </div>
  ) : null;

  const openCreate = (defaultDate?: string) => setModal({ mode: "create", defaultDate });
  const openEdit = (item: ScheduleItem) => setModal({ mode: "edit", initial: item });

  const { upcoming, past } = useMemo(() => {
    const today = startOfDay(new Date()).getTime();
    const up: ScheduleItem[] = [];
    const pa: ScheduleItem[] = [];
    for (const it of visibleItems) {
      const d = startOfDay(new Date(it.scheduledAt)).getTime();
      if (d >= today && it.status !== "cancelled") up.push(it);
      else pa.push(it);
    }
    up.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    pa.sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
    return { upcoming: up, past: pa };
  }, [visibleItems]);

  const list = tab === "upcoming" ? upcoming : past;

  // 日付ごとにグループ化（順序は list に従う）
  const groups = useMemo(() => {
    const map = new Map<string, { date: Date; items: ScheduleItem[] }>();
    for (const it of list) {
      // 日をまたぐ予定は、かかる日すべてに出す
      const start = startOfDay(new Date(it.scheduledAt));
      spanDayKeys(it).forEach((k, i) => {
        if (!map.has(k)) {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          map.set(k, { date: i === 0 ? new Date(it.scheduledAt) : d, items: [] });
        }
        map.get(k)!.items.push(it);
      });
    }
    // 続きの日を足したぶん、日付の並びがずれることがあるので並べ直す（これから＝古い順、過去＝新しい順）
    const dir = tab === "upcoming" ? 1 : -1;
    return Array.from(map.values()).sort((a, b) => dir * (startOfDay(a.date).getTime() - startOfDay(b.date).getTime()));
  }, [list, tab]);

  // 「次の予定」= まだ始まっていない最も近い予定（今日でも時刻が過ぎたものは除く）。
  // 終日予定は時刻が無いため対象外。
  const nextItem = upcoming.find(
    (it) => !it.allDay && new Date(it.scheduledAt).getTime() >= Date.now(),
  );

  return (
    <div className={cn("p-4 md:p-6 max-w-2xl mx-auto pb-10", view === "calendar" && "lg:max-w-5xl")}>
      {/* ページの題と「追加」 */}
      <PageTitle
        title={tt("スケジュール", "Schedule")}
        sub={filterMember === "all"
          ? tt("全員のスケジュール", "Everyone's schedule")
          : isTeamFilter
          ? tt("グローバルチームのスケジュール", "Global team's schedule")
          : (() => {
              const who = members.find((m) => m.id === filterMember)?.name ?? "";
              return filterRole === "sales" ? tt(`${who} さんが営業担当のお客さま`, `${who}'s sales clients`)
                   : filterRole === "all"   ? tt(`${who} さんのスケジュール（営業担当ぶんも）`, `${who}'s schedule (incl. sales clients)`)
                   :                          tt(`${who} さんのスケジュール`, `${who}'s schedule`);
            })()}
        right={
        <div className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => setAddMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 bg-blue-600 text-white text-sm font-semibold rounded-xl px-3.5 py-2 hover:bg-blue-700 transition shadow-sm"
          >
            <Plus size={16} /> {tt("追加", "Add")}
          </button>
          {addMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setAddMenuOpen(false)} />
              <div className="absolute right-0 mt-1 z-20 w-44 bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden py-1">
                {canAddLesson && (
                  <button
                    type="button"
                    onClick={() => { setAddMenuOpen(false); openLesson(); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                  >
                    <Dumbbell size={14} className="text-blue-500" /> {tt("通常レッスン", "Session")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setAddMenuOpen(false); openCreate(); }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                >
                  <CalendarPlus size={14} className="text-green-500" /> {tt("個人予定", "Personal event")}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => { setAddMenuOpen(false); openHourly(); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition"
                  >
                    <Wallet size={14} className="text-amber-500" /> {tt("業務", "Paid task")}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        }
      />

      {/* 表示切替（リスト / 時間軸 / カレンダー） */}
      <div className={cn(tabsWrap, "mb-3")}>
        {([["list", tt("リスト", "List"), List], ["timeline", tt("時間軸", "Timeline"), Clock], ["calendar", tt("カレンダー", "Calendar"), LayoutGrid]] as const).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setView(key)} className={tabButton(view === key)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {/* 絞り込み（担当者・立場・店舗・顧客）を1つの箱に */}
      <SectionBox title={tt("絞り込み", "Filters")} className="mb-3">
      <div className="p-3 space-y-2.5">

      {/* 担当者フィルタ（全員が利用可） */}
      {members.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="w-12 flex-shrink-0 text-xs font-bold text-gray-600">{tt("担当者", "Staff")}</span>
          <select
            value={filterRole === "sales" && !isTeamFilter && salesMembers.some((m) => m.id === filterMember) ? `${SALES_PREFIX}${filterMember}` : filterMember}
            onChange={(e) => {
              const v = e.target.value;
              // 「○○さんが営業担当のお客さま」は、担当者を選んで立場を「営業のお客さま」にするのと同じ
              if (v.startsWith(SALES_PREFIX)) { setFilterMember(v.slice(SALES_PREFIX.length)); setFilterRole("sales"); return; }
              setFilterMember(v);
              if (filterRole === "sales") setFilterRole("trainer");
            }}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {currentMemberId && (
              <option value={currentMemberId}>{tt(`自分（${memberName}）`, `Me (${memberName})`)}</option>
            )}
            <option value="all">{tt("全員のスケジュール", "Everyone")}</option>
            {englishTeamIds.length > 0 && (
              <option value={TEAM_ENGLISH}>{tt("グローバルチーム", "Global team")}</option>
            )}
            {salesMembers.length > 0 && (
              <optgroup label={tt("営業のお客さま", "Sales clients")}>
                {salesMembers.map((m) => (
                  <option key={`s-${m.id}`} value={`${SALES_PREFIX}${m.id}`}>{tt(`${m.name} さんのお客さま`, `${m.name}'s clients`)}</option>
                ))}
              </optgroup>
            )}
            <optgroup label={tt("担当者", "Staff")}>
              {members
                .filter((m) => m.id !== currentMemberId)
                .map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
            </optgroup>
          </select>
        </div>
      )}

      {/* 立場の切り替え。自分が教える回と、担当営業として見る回を分ける */}
      {/* その人が営業担当の予定があるときだけ出す（トレーナーだけの人には要らない） */}
      {filterMember !== "all" && !isTeamFilter && salesIdSet.has(filterMember) && (
        <div className={tabsWrap}>
          {([
            ["trainer", tt("自分のスケジュール", "Coaching")],
            ["sales", tt("営業のお客さま", "Sales clients")],
            ["all", tt("すべて", "All")],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setFilterRole(key)} className={tabButton(filterRole === key, "sm")}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* 店舗フィルタ（その店舗でのレッスン予定一覧） */}
      {stores.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="w-12 flex-shrink-0 text-xs font-bold text-gray-600">{tt("店舗", "Store")}</span>
          <select
            value={filterStore}
            onChange={(e) => setFilterStore(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">{tt("すべての店舗", "All stores")}</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* 顧客フィルタ（その顧客のレッスン予定一覧） */}
      {customers.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="w-12 flex-shrink-0 text-xs font-bold text-gray-600">{tt("顧客", "Client")}</span>
          <CustomerPicker
            className="flex-1 min-w-0" customers={customers} value={filterCustomer} onChange={setFilterCustomer}
            emptyOption={{ value: "all", label: tt("すべての顧客", "All clients") }}
          />
        </div>
      )}
      </div>
      </SectionBox>

      {/* 今月のレッスン件数（担当者別・顧客別） */}
      <MonthlyLessonSummary items={items} isAdmin={isAdmin} currentMemberId={currentMemberId} month={summaryMonth} />

      <ColorLegend />

      {view === "calendar" && cursorBeforeLoaded && earlierNotice}
      {view === "calendar" ? (
        <CalendarView items={visibleItems} isAdmin={isAdmin} cursor={monthCursor} setCursor={setMonthCursor}
          currentMemberId={currentMemberId} onEditPersonal={openEdit} onEditLesson={openEditLesson} onDuplicateLesson={canAddLesson ? openDuplicateLesson : undefined} onEditHourly={openEditHourly}
          onAddPersonal={(ymd) => openCreate(ymd)}
          onAddLesson={canAddLesson ? (ymd) => openLesson(ymd) : undefined}
          onAddHourly={isAdmin ? (ymd) => openHourly(ymd) : undefined} />
      ) : view === "timeline" ? (
        <TimelineView items={visibleItems} isAdmin={isAdmin}
          currentMemberId={currentMemberId} onEditPersonal={openEdit} onEditLesson={openEditLesson} onDuplicateLesson={canAddLesson ? openDuplicateLesson : undefined} onEditHourly={openEditHourly}
          onAddPersonal={(ymd) => openCreate(ymd)}
          onAddLesson={canAddLesson ? (ymd) => openLesson(ymd) : undefined}
          onAddHourly={isAdmin ? (ymd) => openHourly(ymd) : undefined} />
      ) : (
        <>
      {/* 次の予定ハイライト */}
      {nextItem && tab === "upcoming" && (
        <div className="bg-navy-900 border-l-[5px] border-gold-500 p-3 mb-3 text-white">
          <p className="text-xs font-bold text-gold-500 flex items-center gap-1.5">
            <Clock size={12} /> {tt("次の予定", "Up next")}
          </p>
          <div className="flex items-end justify-between mt-1.5">
            <div className="min-w-0">
              <p className="text-lg font-bold truncate">{nextItem.customerName}</p>
              <p className="text-xs text-blue-100 mt-0.5">
                {new Date(nextItem.scheduledAt).toLocaleDateString(lang === "en" ? "en-US" : "ja-JP", { month: "numeric", day: "numeric", weekday: "short", timeZone: "Asia/Tokyo" })}
                {" "}{timeStr(nextItem.scheduledAt)}{nextItem.endAt ? `〜${timeStr(nextItem.endAt)}` : ""}
                {nextItem.location && ` ・ ${nextItem.location}`}
              </p>
            </div>
            <Link href={`/schedule/${nextItem.id}`}
              className="flex-shrink-0 ml-3 bg-white text-blue-700 hover:bg-blue-50 transition px-3 py-1.5 text-xs font-bold">
              {tt("詳細", "Details")}
            </Link>
          </div>
        </div>
      )}

      {/* タブ */}
      <div className={cn(tabsWrap, "mb-3")}>
        {([["upcoming", tt("今後の予定", "Upcoming"), upcoming.length], ["past", tt("過去", "Past"), past.length]] as const).map(([key, label, n]) => (
          <button key={key} onClick={() => setTab(key)} className={tabButton(tab === key)}>
            {label}
            <span className={tabCount(tab === key)}>{n}</span>
          </button>
        ))}
      </div>

      {/* 一覧 */}
      {groups.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">{tab === "upcoming" ? "🌤️" : "🗂️"}</p>
          <p className="text-sm font-semibold text-gray-600">
            {tab === "upcoming" ? tt("今後の予定はありません", "Nothing coming up") : tt("過去のレッスンはありません", "No past sessions")}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <DayGroup key={dayKey(g.date)} date={g.date} items={g.items} isAdmin={isAdmin}
              currentMemberId={currentMemberId} onEditPersonal={openEdit} onEditLesson={openEditLesson} onDuplicateLesson={canAddLesson ? openDuplicateLesson : undefined} onEditHourly={openEditHourly} />
          ))}
        </div>
      )}
      {tab === "past" && <div className="mt-4">{earlierNotice}</div>}
        </>
      )}

      {modal && (
        <PersonalEventModal
          mode={modal.mode}
          initial={modal.initial}
          defaultDate={modal.defaultDate}
          members={members}
          currentMemberId={currentMemberId}
          onClose={() => setModal(null)}
        />
      )}

      {lessonModalOpen && (
        <LessonModal
          isAdmin={isAdmin}
          venueFees={venueFees}
          customers={customers}
          members={members}
          sessionPasses={sessionPasses}
          customerPlans={customerPlans}
          lessons={lessons}
          rentalGyms={rentalGyms}
          fctStores={fctStores} avenirStores={avenirStores}
          stores={stores}
          defaultDate={lessonDate}
          editLesson={editLesson ?? undefined}
          duplicateLesson={duplicateLesson ?? undefined}
          onClose={() => { setLessonModalOpen(false); setEditLesson(null); setDuplicateLesson(null); }}
        />
      )}

      {hourlyModalOpen && (
        <HourlyTaskModal
          members={members}
          defaultDate={hourlyDate}
          editTask={editHourlyTask ?? undefined}
          onClose={() => { setHourlyModalOpen(false); setEditHourlyTask(null); }}
        />
      )}
    </div>
  );
}
