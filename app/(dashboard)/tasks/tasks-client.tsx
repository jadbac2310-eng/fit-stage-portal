"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Plus, X, Trash2, CalendarClock, CalendarCheck, UserRound, Pencil, Check, Lock } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { MemberLabel } from "@/components/ui/member-label";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { assertActionOk, type ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import {
  TASK_CATEGORIES, TASK_STATUSES, TASK_STATUS_CLASS, TASK_CATEGORY_CLASS, isTaskDone, isTaskOverdue,
  type Task,
} from "@/lib/tasks-types";
import { createTaskAction, updateTaskAction, updateTaskStatusAction, deleteTaskAction } from "./actions";
import { PageTitle, tabsWrap, tabButton } from "@/components/ui/page-title";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, weekdayLabel, type Lang } from "@/lib/i18n";

/** 状況の英語（データは日本語のまま） */
const STATUS_EN: Record<string, string> = { "未着手": "To do", "進行中": "In progress", "完了": "Done" };
/** ジャンルの英語（データは日本語のまま。知らないジャンルはそのまま出す） */
const CATEGORY_EN: Record<string, string> = {
  "ホテル営業": "Hotel sales", "サイト・SEO": "Website / SEO", "経理": "Accounting", "採用": "Hiring", "法人": "Corporate", "新店舗": "New studio", "その他": "Other",
};
const categoryLabel = (c: string, lang: Lang) => (lang === "en" ? CATEGORY_EN[c] ?? c : c);

type MemberLite = { id: string; name: string; avatarUrl?: string };

function pad(n: number) { return String(n).padStart(2, "0"); }

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 「11/13(金)」 */
function dueLabel(ymd: string, lang: Lang): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return `${m}/${d}(${weekdayLabel(lang, w)})`;
}

const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white";
const labelClass = "text-xs font-semibold text-gray-600 mb-1.5 block";

function SubmitButtons({ locked, label, onCancel }: { locked: boolean; label: string; onCancel?: () => void }) {
  const lang = useLang();
  const tt = makeT(lang);
  return (
    <div className="flex gap-2">
      {onCancel && (
        <button type="button" onClick={onCancel} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">{tt("キャンセル", "Cancel")}</button>
      )}
      <button type="submit" disabled={locked} className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold transition flex items-center justify-center gap-2">
        {locked && <Spinner size={14} />}{locked ? tt("保存中...", "Saving...") : label}
      </button>
    </div>
  );
}

/** フォーム送信 → サーバーアクション。revalidatePath で最新の画面が同じ往復で返るので router.refresh() はしない */
function useActionForm(action: (fd: FormData) => Promise<ActionResult>, onDone?: () => void) {
  const { locked, run } = useSubmitLock();
  const [error, setError] = useState("");
  const tt = makeT(useLang());
  async function submit(fd: FormData) {
    setError("");
    await run(async () => {
      try { assertActionOk(await action(fd)); onDone?.(); }
      catch (e) { setError(e instanceof Error ? e.message : tt("保存に失敗しました", "Could not save")); }
    });
  }
  return { locked, error, submit };
}

function Badge({ text, className }: { text: string; className?: string }) {
  return <span className={cn("text-[11px] font-semibold rounded-full px-2.5 py-0.5 whitespace-nowrap", className)}>{text}</span>;
}

// ─── 入力欄（追加・編集で共通） ─────────────────────────
function TaskFields({ task, members, idPrefix, personal }: { task?: Task; members: MemberLite[]; idPrefix: string; personal?: boolean }) {
  const lang = useLang();
  const tt = makeT(lang);
  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-title`}>{tt("やること", "Task")}<span className="text-red-500"> *</span></label>
        <input id={`${idPrefix}-title`} name="title" defaultValue={task?.title} required placeholder={personal ? tt("例: お客さまの声を1件もらう", "e.g. Get one client review") : tt("例: 企画書を作る", "e.g. Write a proposal")} className={inputClass} />
      </div>
      {/* 自分のやることは、ジャンルと担当を聞かない（担当は本人に決まる） */}
      {!personal && <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelClass} htmlFor={`${idPrefix}-category`}>{tt("ジャンル", "Category")}</label>
          <select id={`${idPrefix}-category`} name="category" defaultValue={task?.category ?? "その他"} className={inputClass}>
            {TASK_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c, lang)}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`${idPrefix}-assignee`}>{tt("担当", "Assignee")}</label>
          <select id={`${idPrefix}-assignee`} name="assigneeId" defaultValue={task?.assigneeId ?? ""} className={inputClass}>
            <option value="">{tt("未割当", "Unassigned")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
      </div>}
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-due`}>{tt("期限（任意）", "Due date (optional)")}</label>
        <input id={`${idPrefix}-due`} name="dueOn" type="date" defaultValue={task?.dueOn} className={inputClass} />
        <p className="text-[11px] text-gray-500 mt-1 flex items-center gap-1"><CalendarCheck size={11} />{personal ? tt("期限を入れると、自分のスケジュールに入ります", "With a due date, it goes on your schedule") : tt("期限と担当があれば、担当者のスケジュールに入ります（担当者にLINEでもお知らせ）", "With a due date and assignee, it goes on their schedule (they also get a LINE message)")}</p>
      </div>
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-memo`}>{tt("メモ（任意）", "Memo (optional)")}</label>
        <textarea id={`${idPrefix}-memo`} name="memo" rows={3} defaultValue={task?.memo} placeholder={tt("決まっていること・気をつけること", "Details, things to watch")} className={inputClass} />
      </div>
    </>
  );
}

// ─── 1件 ─────────────────────────────────────────────
function TaskCard({ task, members, meId, isAdmin, today, personal }: { task: Task; members: MemberLite[]; meId?: string; isAdmin: boolean; today: string; personal?: boolean }) {
  const lang = useLang();
  const tt = makeT(lang);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [, startTransition] = useTransition();
  const [status, setOptimisticStatus] = useOptimistic(task.status);
  const del = useSubmitLock();
  const form = useActionForm(updateTaskAction.bind(null, task.id), () => setEditing(false));
  const assignee = members.find((m) => m.id === task.assigneeId);
  const done = status === "完了";
  const overdue = !done && isTaskOverdue(task, today);
  // 自分のやることは本人がいつでも消せる。会社のやることは作った人か管理者
  const canDelete = personal || isAdmin || (!!meId && task.createdById === meId);

  function changeStatus(value: string) {
    if (value === status) return;
    startTransition(async () => {
      setOptimisticStatus(value);
      try { assertActionOk(await updateTaskStatusAction(task.id, value)); }
      catch (e) { alert(e instanceof Error ? e.message : tt("変更に失敗しました", "Could not change")); }
    });
  }

  function handleDelete() {
    if (!confirm(tt("このやることを削除しますか？", "Delete this task?"))) return;
    del.run(async () => {
      try { assertActionOk(await deleteTaskAction(task.id)); }
      catch (e) { alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Could not delete")); }
    });
  }

  return (
    <div className={cn("bg-white rounded-2xl border", overdue ? "border-red-300" : "border-gray-200", done && "opacity-70")}>
      <div className="flex items-start gap-3 p-4">
        {/* 完了チェック。押した瞬間に見た目を変え、保存は裏で行う */}
        <button
          type="button" onClick={() => changeStatus(done ? "未着手" : "完了")}
          aria-label={done ? tt("未着手に戻す", "Mark as to do") : tt("完了にする", "Mark as done")}
          className={cn("mt-0.5 w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition",
            done ? "bg-emerald-500 border-emerald-500 text-white" : "border-gray-300 text-transparent hover:border-emerald-400")}
        ><Check size={14} strokeWidth={3} /></button>

        <button onClick={() => setOpen(!open)} className="flex-1 min-w-0 text-left" aria-expanded={open}>
          <p className={cn("text-[15px] font-bold leading-snug", done ? "text-gray-400 line-through" : "text-gray-900")}>{task.title}</p>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs text-gray-500">
            {!personal && <Badge text={categoryLabel(task.category, lang)} className={TASK_CATEGORY_CLASS[task.category] ?? TASK_CATEGORY_CLASS["その他"]} />}
            {status === "進行中" && <Badge text={tt("進行中", "In progress")} className={TASK_STATUS_CLASS["進行中"]} />}
            {!personal && (assignee
              ? <MemberLabel name={assignee.name} avatarUrl={assignee.avatarUrl} textClassName="text-xs text-gray-600" />
              : !done && <span className="inline-flex items-center gap-1 text-amber-600"><UserRound size={12} />{tt("未割当", "Unassigned")}</span>)}
            {task.dueOn && (
              <span className={cn("inline-flex items-center gap-1 tabular-nums", overdue ? "text-red-600 font-semibold" : "")}>
                <CalendarClock size={12} />{dueLabel(task.dueOn, lang)}{overdue ? tt("（期限切れ）", " (overdue)") : ""}
              </span>
            )}
          </div>
        </button>
        <button onClick={() => setOpen(!open)} aria-label={open ? tt("閉じる", "Close") : tt("開く", "Open")} className="flex-shrink-0 mt-0.5 text-gray-400">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          <div className="flex gap-1.5">
            {TASK_STATUSES.map((s) => (
              <button key={s} type="button" onClick={() => changeStatus(s)}
                className={cn("px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap transition",
                  status === s ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-500 border-gray-200")}
              >{tt(s, STATUS_EN[s] ?? s)}</button>
            ))}
          </div>

          {editing ? (
            <form action={form.submit} className="border-2 border-blue-300 rounded-xl p-3 space-y-3">
              <TaskFields task={task} members={members} idPrefix={`e-${task.id}`} personal={personal} />
              {form.error && <p className="text-xs text-red-500">{form.error}</p>}
              <SubmitButtons locked={form.locked} label={tt("保存する", "Save")} onCancel={() => setEditing(false)} />
            </form>
          ) : (
            <>
              {task.memo && (
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">{task.memo}</p>
                </div>
              )}
              <div className="flex items-center gap-3">
                <button onClick={() => setEditing(true)} className="text-xs text-blue-600 font-semibold inline-flex items-center gap-1"><Pencil size={12} />{tt("編集", "Edit")}</button>
                {task.eventId && <span className="text-[11px] text-emerald-600 inline-flex items-center gap-1"><CalendarCheck size={11} />{tt("スケジュールに登録済み", "On your schedule")}</span>}
                {canDelete && (
                  <button onClick={handleDelete} disabled={del.locked} aria-label={tt("削除", "Delete")} className="ml-auto p-1 text-gray-300 hover:text-red-500 transition"><Trash2 size={14} /></button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 追加 ─────────────────────────────────────────────
function AddTaskForm({ members, onClose, personal }: { members: MemberLite[]; onClose: () => void; personal?: boolean }) {
  const lang = useLang();
  const tt = makeT(lang);
  const form = useActionForm(createTaskAction, onClose);
  return (
    <div className="bg-white rounded-2xl border-2 border-blue-400 p-5 mb-4 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-bold text-gray-900">{tt("やることを追加", "Add task")}</p>
        <button onClick={onClose} aria-label={tt("閉じる", "Close")} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
      </div>
      <form action={form.submit} className="space-y-3">
        <TaskFields members={members} idPrefix="new" personal={personal} />
        {form.error && <p className="text-xs text-red-500">{form.error}</p>}
        <SubmitButtons locked={form.locked} label={tt("追加する", "Add")} onCancel={onClose} />
      </form>
    </div>
  );
}

// ─── 一覧 ─────────────────────────────────────────────
/**
 * やること。personal＝自分だけのやること（代表・管理者以外の人）。
 * 自分のやることでは、ジャンル・担当・絞り込みを出さない（自分しか使わない一覧なので、書いて消すだけにする）。
 */
export function TasksClient({ tasks, members, meId, isAdmin, personal = false }: { tasks: Task[]; members: MemberLite[]; meId?: string; isAdmin: boolean; personal?: boolean }) {
  const lang = useLang();
  const tt = makeT(lang);
  const [view, setView] = useState<"open" | "done">("open");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showAdd, setShowAdd] = useState(false);
  // 代表・管理者以外の人には「会社のやること」の入口だけ見せ、開くと「管理者のみ」と出す（中身は渡していない）
  const [area, setArea] = useState<"mine" | "company">("mine");
  const locked = personal && area === "company";
  const today = useMemo(() => todayStr(), []);

  const openTasks = tasks.filter((t) => !isTaskDone(t));
  const doneTasks = tasks.filter(isTaskDone).sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
  const base = view === "open" ? openTasks : doneTasks;

  const byAssignee = base.filter((t) => {
    if (assigneeFilter === "me") return t.assigneeId === meId;
    if (assigneeFilter === "none") return !t.assigneeId;
    if (assigneeFilter !== "all") return t.assigneeId === assigneeFilter;
    return true;
  });
  const filtered = categoryFilter === "all" ? byAssignee : byAssignee.filter((t) => t.category === categoryFilter);
  const overdueCount = openTasks.filter((t) => isTaskOverdue(t, today)).length;
  const unassigned = openTasks.filter((t) => !t.assigneeId).length;
  const assignedMembers = members.filter((m) => m.id !== meId && tasks.some((t) => t.assigneeId === m.id));
  const categories = [...TASK_CATEGORIES, ...Array.from(new Set(tasks.map((t) => t.category))).filter((c) => !(TASK_CATEGORIES as readonly string[]).includes(c))];

  const chip = (active: boolean) => cn(
    "px-3 py-1.5 rounded-full text-xs font-semibold border transition whitespace-nowrap",
    active ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50",
  );

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto pb-10">
      <PageTitle
        title={tt("やること", "To-do")}
        sub={
          <>
            {locked ? tt("会社のやること", "Company to-dos") : personal ? tt("自分だけのやること（ほかの人には見えません）", "Your own to-dos (only you can see them)") : tt("会社のやること（代表・管理者だけに見えます）", "Company to-dos (only the owner and admins can see them)")}{!locked && tt(` 残り${openTasks.length}件`, ` · ${openTasks.length} open`)}{!locked && overdueCount > 0 && <span className="text-red-600 font-semibold">{tt(`・期限切れ${overdueCount}件`, ` · ${overdueCount} overdue`)}</span>}
          </>
        }
        right={
          !showAdd && !locked && (
            <button onClick={() => setShowAdd(true)} className="flex-shrink-0 inline-flex items-center gap-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold px-3 py-2 rounded-xl transition">
              <Plus size={15} /> {tt("追加", "Add")}
            </button>
          )
        }
      />

      {personal && (
        <div className={cn(tabsWrap, "mb-3")}>
          <button className={tabButton(area === "mine")} onClick={() => setArea("mine")}>{tt("自分のやること", "My to-dos")}</button>
          <button className={tabButton(area === "company")} onClick={() => { setArea("company"); setShowAdd(false); }}>
            <Lock size={13} /> {tt("会社のやること", "Company to-dos")}
          </button>
        </div>
      )}

      {locked ? (
        <div className="bg-white border border-[var(--portal-line)] px-4 py-12 text-center">
          <Lock size={28} className="mx-auto text-gray-400" />
          <p className="mt-3 text-sm font-bold text-gray-800">{tt("会社のやることは、管理者のみ見られます", "Only admins can see company to-dos")}</p>
          <p className="mt-1 text-xs text-gray-500">{tt("自分のやることは「自分のやること」に書いておけます", "You can keep your own list under \"My to-dos\"")}</p>
          <button onClick={() => setArea("mine")} className="mt-4 text-xs font-bold text-blue-700 underline underline-offset-2">{tt("自分のやることへ戻る", "Back to my to-dos")}</button>
        </div>
      ) : (<>
      {showAdd && <AddTaskForm members={members} onClose={() => setShowAdd(false)} personal={personal} />}

      <div className="flex border-b border-gray-200 mb-3">
        {([["open", tt(`やること（${openTasks.length}）`, `Open (${openTasks.length})`)], ["done", tt(`完了済み（${doneTasks.length}）`, `Done (${doneTasks.length})`)]] as const).map(([v, label]) => (
          <button key={v} onClick={() => setView(v)}
            className={cn("flex-1 pb-2 text-sm font-semibold border-b-2 -mb-px transition",
              view === v ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500")}>
            {label}
          </button>
        ))}
      </div>

      {!personal && <div className="space-y-2 mb-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button className={chip(assigneeFilter === "all")} onClick={() => setAssigneeFilter("all")}>{tt("全員", "Everyone")}</button>
          {meId && <button className={chip(assigneeFilter === "me")} onClick={() => setAssigneeFilter("me")}>{tt("自分の担当", "Mine")}</button>}
          <button className={chip(assigneeFilter === "none")} onClick={() => setAssigneeFilter("none")}>{tt("未割当", "Unassigned")} {unassigned}</button>
          {assignedMembers.map((m) => (
            <button key={m.id} className={chip(assigneeFilter === m.id)} onClick={() => setAssigneeFilter(m.id)}>{m.name}</button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button className={chip(categoryFilter === "all")} onClick={() => setCategoryFilter("all")}>{tt("すべて", "All")} <span className="opacity-60 tabular-nums">{byAssignee.length}</span></button>
          {categories.map((c) => {
            const n = byAssignee.filter((t) => t.category === c).length;
            if (n === 0 && categoryFilter !== c) return null;
            return <button key={c} className={chip(categoryFilter === c)} onClick={() => setCategoryFilter(c)}>{categoryLabel(c, lang)} <span className="opacity-60 tabular-nums">{n}</span></button>;
          })}
        </div>
      </div>}

      {tasks.length === 0 ? (
        <p className="text-center text-sm text-gray-500 py-16">{personal ? tt("自分のやることを書いておく場所です。右上の「追加」から入れてください", "Keep your own to-do list here. Tap \"Add\" at the top right.") : tt("やることがまだありません", "No tasks yet")}</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-sm text-gray-500 py-12">{view === "done" ? tt("完了したものはまだありません", "Nothing done yet") : tt("条件に合うやることはありません", "No matching tasks")}</p>
      ) : view === "done" || personal ? (
        <div className="space-y-2">
          {filtered.map((t) => <TaskCard key={t.id} task={t} members={members} meId={meId} isAdmin={isAdmin} today={today} personal={personal} />)}
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((c) => {
            const rows = filtered.filter((t) => t.category === c);
            if (rows.length === 0) return null;
            return (
              <section key={c}>
                <h2 className="text-sm font-bold text-gray-900 mb-2">
                  {categoryLabel(c, lang)}<span className="ml-1.5 text-xs font-normal text-gray-400">{tt(`${rows.length}件`, `${rows.length}`)}</span>
                </h2>
                <div className="space-y-2">
                  {rows.map((t) => <TaskCard key={t.id} task={t} members={members} meId={meId} isAdmin={isAdmin} today={today} />)}
                </div>
              </section>
            );
          })}
        </div>
      )}
      </>)}
    </div>
  );
}
