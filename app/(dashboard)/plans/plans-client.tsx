"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Plus, Pencil, Trash2, X, Search,
  ChevronDown, ChevronUp, CalendarRange, Ticket,
} from "lucide-react";
import { CustomerPlanRecord, ContractPlan, CONTRACT_PLAN_LABEL } from "@/lib/customer-plans-types";
import { Customer, isGoneStatus } from "@/lib/customers-types";
import { SessionPass, type PassUsageRow } from "@/lib/session-passes-types";
import { LESSON_STATUS_LABEL } from "@/lib/lessons-types";
import {
  updatePlanAction, deletePlanAction,
  updateSessionPassAction, deleteSessionPassAction, getPassUsageAction,
} from "./actions";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/spinner";
import { AuthorStamp } from "@/components/ui/author-stamp";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { CustomerPicker, normalizeForSearch } from "@/components/ui/customer-picker";
import { SessionPassForm } from "./session-pass-form";
import { assertActionOk, type ActionResult } from "@/lib/action-result";

import { PageTitle, tabsWrap, tabButton } from "@/components/ui/page-title";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, courseLabel, LESSON_STATUS_EN } from "@/lib/i18n";
type MemberNames = Record<string, string>;
// プラン選択時の標準金額（プランマスタ由来）
type PlanDefault = { name: string; amount: number };
// 回数券の標準金額 { 人数: { 回数: 金額 } }（プランマスタ由来）
type SessionPassPriceMap = Record<number, Record<number, number>>;

// ─── バッジ ───────────────────────────────────────────
function PlanBadge({ plan }: { plan: ContractPlan }) {
  const colors: Record<ContractPlan, string> = {
    "月2回": "bg-sky-100 text-sky-700",
    "月4回": "bg-blue-100 text-blue-700",
    "月8回": "bg-indigo-100 text-indigo-700",
  };
  const lang = useLang();
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium", colors[plan])}>
      {lang === "en" ? courseLabel(plan, lang) : CONTRACT_PLAN_LABEL[plan]}
    </span>
  );
}

function StatusLabel({ startedAt, endedAt }: { startedAt: string; endedAt?: string }) {
  const tt = makeT(useLang());
  const today = new Date().toISOString().slice(0, 10);
  if (endedAt && endedAt < today) return <span className="text-xs text-gray-400">{tt("終了", "Ended")}</span>;
  if (startedAt > today)          return <span className="text-xs text-blue-500 font-medium">{tt("開始前", "Not started")}</span>;
  return <span className="text-xs text-green-600 font-medium">{tt("適用中", "Active")}</span>;
}

// ─── 月額プラン（以前の記録の編集用。新しく足す入口はもう無い） ─────
function PlanForm({
  defaultValues, fixedCustomerId, planDefaults, onClose, action, submitLabel,
}: {
  defaultValues?: Partial<CustomerPlanRecord>;
  fixedCustomerId: string;
  planDefaults: PlanDefault[];
  onClose: () => void;
  action: (fd: FormData) => Promise<ActionResult | void>;
  submitLabel: string;
}) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const { locked: loading, run } = useSubmitLock();
  const [error, setError] = useState("");
  const [selectedPlan, setSelectedPlan] = useState(defaultValues?.plan ?? "");
  const [price, setPrice] = useState(defaultValues?.price?.toString() ?? "");

  async function handleSubmit(fd: FormData) {
    await run(async () => {
      setError("");
      try { assertActionOk(await action(fd)); onClose(); router.refresh(); }
      catch (e) { setError(e instanceof Error ? e.message : tt("エラーが発生しました", "Something went wrong")); }
    });
  }

  const inputClass = "w-full min-w-0 max-w-full box-border px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "text-xs font-semibold text-gray-600 mb-1.5 block";

  return (
    <form action={handleSubmit} className="space-y-4">
      <input type="hidden" name="customerId" value={fixedCustomerId} />

      <div>
        <label className={labelClass}>{tt("プラン", "Plan")} <span className="text-red-500">*</span></label>
        <select
          name="plan"
          required
          value={selectedPlan}
          onChange={(e) => {
            const plan = e.target.value;
            setSelectedPlan(plan);
            const def = planDefaults.find((d) => d.name === plan);
            if (def) setPrice(String(def.amount));
          }}
          className={inputClass}
        >
          <option value="">{tt("選択...", "Select...")}</option>
          {planDefaults.map((d) => (
            <option key={d.name} value={d.name}>{courseLabel(d.name, lang)}</option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClass}>{tt("金額（月額・税込）", "Amount (monthly, incl. tax)")}</label>
        <input
          name="price"
          type="number"
          min="0"
          step="1"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={tt("例: 36400", "e.g. 36400")}
          className={inputClass}
        />
        <p className="text-xs text-gray-400 mt-1">{tt("単価は「金額 ÷ 月回数」で売上計算に使われます", "Price per session = amount ÷ sessions per month (used for sales)")}</p>
      </div>

      <div>
        <label className={labelClass}>{tt("購入日", "Purchase date")}</label>
        <input name="purchasedAt" type="date" defaultValue={defaultValues?.purchasedAt ?? defaultValues?.startedAt} className={inputClass} />
        <p className="text-xs text-gray-400 mt-1">{tt("この月の請求書に計上されます（空欄なら適用開始日）", "Charged on this month's invoice (if empty, the start date)")}</p>
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-0">
          <label className={labelClass}>{tt("適用開始日", "Start date")} <span className="text-red-500">*</span></label>
          <input name="startedAt" type="date" required defaultValue={defaultValues?.startedAt} className={inputClass} />
        </div>
        <div className="flex-1 min-w-0">
          <label className={labelClass}>{tt("適用終了日", "End date")}</label>
          <input name="endedAt" type="date" defaultValue={defaultValues?.endedAt} className={inputClass} />
          <p className="text-xs text-gray-400 mt-1">{tt("空白 = 現在も継続中", "Empty = still ongoing")}</p>
        </div>
      </div>

      <div>
        <label className={labelClass}>{tt("メモ", "Notes")}</label>
        <input name="note" defaultValue={defaultValues?.note} placeholder={tt("備考など", "Any notes")} className={inputClass} />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition">
          {tt("キャンセル", "Cancel")}
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold transition flex items-center justify-center gap-2">
          {loading && <Spinner size={14} />}{loading ? tt("保存中...", "Saving...") : submitLabel}
        </button>
      </div>
    </form>
  );
}

// ─── プラン1件 ────────────────────────────────────────
function PlanItem({ record, customer, planDefaults, isAdmin, memberNames }: {
  record: CustomerPlanRecord; customer: Customer;
  planDefaults: PlanDefault[]; isAdmin: boolean; memberNames: MemberNames;
}) {
  const router = useRouter();
  const tt = makeT(useLang());
  const [editing, setEditing] = useState(false);
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const boundUpdate = updatePlanAction.bind(null, record.id, customer.id);

  if (editing) return (
    <div className="bg-blue-50 rounded-xl p-4 border border-blue-200 my-2">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-gray-700">{tt("プランを編集", "Edit plan")}</p>
        <button onClick={() => setEditing(false)} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
      </div>
      <PlanForm defaultValues={record} fixedCustomerId={customer.id} planDefaults={planDefaults}
        onClose={() => setEditing(false)} action={boundUpdate} submitLabel={tt("保存する", "Save")} />
    </div>
  );

  return (
    <div className="flex items-center gap-3 py-3 border-b border-gray-100 last:border-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <PlanBadge plan={record.plan} />
          <StatusLabel startedAt={record.startedAt} endedAt={record.endedAt} />
        </div>
        <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
          <CalendarRange size={10} className="flex-shrink-0" />
          {record.startedAt} {tt("～", "–")} {record.endedAt ?? tt("現在", "now")}
        </p>
        {record.note && <p className="text-xs text-gray-400 mt-0.5">{record.note}</p>}
        <AuthorStamp
          createdByName={record.createdById ? memberNames[record.createdById] : undefined}
          createdAt={record.createdAt}
          updatedByName={record.updatedById ? memberNames[record.updatedById] : undefined}
          updatedAt={record.updatedAt}
          className="mt-1"
        />
      </div>
      {isAdmin && (
        <div className="flex items-center gap-1 flex-shrink-0">
          <button onClick={() => setEditing(true)}
            className="p-1.5 text-gray-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition">
            <Pencil size={12} />
          </button>
          <button onClick={() => {
            if (deleting) return;
            if (!confirm(tt("このプランを削除しますか？", "Delete this plan?"))) return;
            runDelete(async () => {
              try { assertActionOk(await deletePlanAction(record.id)); router.refresh(); }
              catch (e) { alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Couldn't delete")); }
            });
          }} disabled={deleting}
            className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition disabled:opacity-50">
            {deleting ? <Spinner size={12} /> : <Trash2 size={12} />}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── 回数券1件 ───────────────────────────────────────
function SessionPassItem({ pass, sessionPassPriceMap, isAdmin, memberNames }: {
  pass: SessionPass; sessionPassPriceMap: SessionPassPriceMap; isAdmin: boolean; memberNames: MemberNames;
}) {
  const router = useRouter();
  const tt = makeT(useLang());
  const [editing, setEditing] = useState(false);
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const { locked: loading, run } = useSubmitLock();
  const [personCount, setPersonCount] = useState(pass.personCount ?? 1);
  const [totalCount, setTotalCount] = useState(String(pass.totalCount));
  const [price, setPrice] = useState(pass.price != null ? String(pass.price) : "");

  const inputClass = "w-full min-w-0 max-w-full box-border px-3 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500";

  async function handleEdit(fd: FormData) {
    await run(async () => {
      assertActionOk(await updateSessionPassAction(pass.id, fd));
      setEditing(false);
      router.refresh();
    });
  }

  if (editing) return (
    <form action={handleEdit} className="bg-amber-50 rounded-xl p-3 border border-amber-200 space-y-2 my-1">
      <input type="hidden" name="personCount" value={personCount} />
      <div>
        <p className="text-xs font-medium text-gray-600 mb-1">{tt("人数", "People")}</p>
        <div className="flex gap-2">
          {[1, 2].map((n) => (
            <button key={n} type="button"
              onClick={() => {
                setPersonCount(n);
                const cnt = parseInt(totalCount, 10);
                const def = sessionPassPriceMap[n]?.[cnt];
                if (def != null) setPrice(String(def));
              }}
              className={`flex-1 py-1.5 rounded-lg border text-xs font-medium transition ${
                personCount === n ? "bg-amber-500 border-amber-500 text-white" : "border-gray-300 text-gray-600 hover:bg-gray-50"
              }`}
            >{tt(`${n}名様`, n === 1 ? "1 person" : `${n} people`)}</button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("回数", "Sessions")}</p>
          <input name="totalCount" type="number" min="1" required value={totalCount}
            onChange={(e) => {
              setTotalCount(e.target.value);
              const n = parseInt(e.target.value, 10);
              const def = sessionPassPriceMap[personCount]?.[n];
              if (def != null && price === "") setPrice(String(def));
            }}
            className={inputClass} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("金額（税込）", "Amount (incl. tax)")}</p>
          <input name="price" type="number" min="0" step="1" value={price}
            onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("購入日", "Purchase date")}</p>
          <input name="purchasedAt" type="date" required defaultValue={pass.purchasedAt} className={inputClass} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-600 mb-1">{tt("有効期限", "Expiry date")}</p>
          <input name="expiredAt" type="date" defaultValue={pass.expiredAt} className={inputClass} />
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-gray-600 mb-1">{tt("メモ", "Notes")}</p>
        <input name="note" defaultValue={pass.note} placeholder={tt("備考など", "Any notes")} className={inputClass} />
      </div>
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => setEditing(false)}
          className="flex-1 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50">
          {tt("キャンセル", "Cancel")}
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white text-xs font-semibold flex items-center justify-center gap-1">
          {loading && <Spinner size={12} />}{loading ? tt("保存中...", "Saving...") : tt("保存する", "Save")}
        </button>
      </div>
    </form>
  );

  return (
    <div className={cn(
      "px-3 py-2 rounded-xl text-xs border",
      pass.remainingCount === 0 ? "bg-gray-50 border-gray-200 text-gray-400" :
      pass.remainingCount <= 2  ? "bg-red-50 border-red-200" :
                                  "bg-amber-50 border-amber-200"
    )}>
    <div className="flex items-center gap-2">
      <Ticket size={12} className={pass.remainingCount === 0 ? "text-gray-300" : "text-amber-500"} />
      <div className="flex-1">
        <span className="font-semibold">{tt(`${pass.totalCount}回券`, `${pass.totalCount}-session pass`)}</span>
        {pass.personCount === 2 && <span className="ml-1 text-gray-500">{tt("2名様", "2 people")}</span>}
        <span className={cn("ml-2 font-bold",
          pass.remainingCount === 0 ? "text-gray-400" :
          pass.remainingCount <= 2  ? "text-red-600"  : "text-amber-700")}>
          {tt(`残り${pass.remainingCount}回`, `${pass.remainingCount} left`)}
        </span>
        {pass.remainingCount === 0 && <span className="ml-1 text-gray-400">{tt("（使い切り）", "(used up)")}</span>}
        <AuthorStamp
          createdByName={pass.createdById ? memberNames[pass.createdById] : undefined}
          createdAt={pass.createdAt}
          updatedByName={pass.updatedById ? memberNames[pass.updatedById] : undefined}
          updatedAt={pass.updatedAt}
          className="mt-0.5"
        />
      </div>
      <span className="text-gray-400 self-start">{pass.purchasedAt}{pass.expiredAt && `${tt("～", " – ")}${pass.expiredAt}`}</span>
      {isAdmin && (
        <div className="flex items-center gap-0.5">
          <button onClick={() => setEditing(true)}
            className="p-1 text-gray-300 hover:text-amber-500 transition">
            <Pencil size={11} />
          </button>
          <button onClick={() => {
            if (deleting) return;
            if (!confirm(tt("この回数券を削除しますか？", "Delete this session pass?"))) return;
            runDelete(async () => {
              try { assertActionOk(await deleteSessionPassAction(pass.id)); router.refresh(); }
              catch (e) { alert(e instanceof Error ? e.message : tt("削除に失敗しました", "Couldn't delete")); }
            });
          }} disabled={deleting}
            className="p-1 text-gray-300 hover:text-red-400 transition disabled:opacity-50">
            {deleting ? <Spinner size={11} /> : <Trash2 size={11} />}
          </button>
        </div>
      )}
    </div>
    <PassUsage pass={pass} />
    </div>
  );
}

// ─── 回数券をいつ使ったか（押したときだけ読む。2026-12-25 尚樹） ───
function usageDate(iso: string, lang: "ja" | "en"): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const hm = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const ymd = `${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  const w = lang === "en" ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] : "日月火水木金土"[d.getUTCDay()];
  return lang === "en" ? `${w} ${ymd} ${hm}` : `${ymd}(${w}) ${hm}`;
}

function PassUsage({ pass }: { pass: SessionPass }) {
  const lang = useLang();
  const tt = makeT(lang);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PassUsageRow[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const used = pass.totalCount - pass.remainingCount;

  async function toggle() {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (rows || loading) return;
    setLoading(true); setError("");
    try {
      const res = await getPassUsageAction(pass.id);
      if (res.ok) setRows(res.rows); else setError(res.error);
    } catch {
      setError(tt("読み込めませんでした。もう一度押してください", "Couldn't load. Please try again."));
    } finally { setLoading(false); }
  }

  const held = rows?.filter((r) => r.ordinal) ?? [];
  const statusLabel = (st: string) => lang === "en" ? (LESSON_STATUS_EN[st] ?? st) : (LESSON_STATUS_LABEL[st as keyof typeof LESSON_STATUS_LABEL] ?? st);
  const statusCls = (st: string) =>
    st === "completed" ? "text-green-700" : st === "scheduled" ? "text-blue-700" : st === "cancelled_same_day" ? "text-amber-700" : "text-gray-400";

  return (
    <div className="mt-1.5 pt-1.5 border-t border-black/5">
      <button type="button" onClick={toggle} aria-expanded={open}
        className="flex items-center gap-1 text-[11px] font-semibold text-gray-600 hover:text-gray-900">
        <ChevronDown size={12} className={cn("transition", open && "rotate-180")} />
        {open ? tt("使った日をたたむ", "Hide usage") : tt(`使った日を見る（${used}回）`, `Show usage (${used})`)}
      </button>
      {open && (
        <div className="mt-1.5 text-gray-700">
          {loading && <p className="flex items-center gap-1.5 text-[11px] text-gray-500 py-1"><Spinner size={11} />{tt("読み込み中…", "Loading…")}</p>}
          {error && (
            <p className="text-[11px] text-red-600 py-1">{error}{" "}
              <button type="button" className="underline" onClick={() => { setOpen(false); setRows(null); setError(""); }}>{tt("閉じる", "Close")}</button>
            </p>
          )}
          {rows && rows.length === 0 && <p className="text-[11px] text-gray-500 py-1">{tt("まだ、この回数券を使ったレッスンはありません。", "No lessons have used this pass yet.")}</p>}
          {rows && rows.length > 0 && (
            <ul className="divide-y divide-black/5 bg-white/70 rounded-lg border border-black/5">
              {rows.map((r) => (
                <li key={r.lessonId}>
                  <Link href={`/schedule/${r.lessonId}`} className={cn("flex items-baseline gap-2 px-2.5 py-1.5 hover:bg-white", !r.ordinal && "text-gray-400")}>
                    <span className="w-9 flex-shrink-0 font-bold tabular-nums">{r.ordinal ? tt(`${r.ordinal}回目`, `#${r.ordinal}`) : "—"}</span>
                    <span className="flex-1 min-w-0">
                      <span className={cn("tabular-nums", !r.ordinal && "line-through")}>{usageDate(r.scheduledAt, lang)}</span>
                      {r.trainerName && <span className="block text-[11px] text-gray-500 truncate">{r.trainerName}</span>}
                    </span>
                    <span className={cn("flex-shrink-0 font-semibold", statusCls(r.status))}>{statusLabel(r.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {rows && rows.length > 0 && (
            <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
              {tt("予定の回も、登録したときに1回ぶん減っています。キャンセルの回は回数が減りません（当日キャンセルは1回ぶん減ります）。",
                  "Scheduled lessons already count as used. Cancelled lessons don't use a session (late cancels do).")}
              {held.length !== used && (
                <span className="block text-amber-700">
                  {tt(`※ レッスンの記録は${held.length}回、回数券の減りは${used}回で、数が合っていません（回数券の回数を手で直した・レッスンを消した、など）。`,
                      `Note: ${held.length} lessons are recorded, but the pass shows ${used} used (the count may have been edited by hand, or a lesson was deleted).`)}
                </span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 回数券一覧（使い切った券は畳む） ─────────────────
export function SessionPassList({ passes, sessionPassPriceMap, isAdmin, memberNames }: {
  passes: SessionPass[]; sessionPassPriceMap: SessionPassPriceMap; isAdmin: boolean; memberNames: MemberNames;
}) {
  const [showUsed, setShowUsed] = useState(false);
  const tt = makeT(useLang());
  if (passes.length === 0) return <p className="text-xs text-gray-400 py-1">{tt("回数券なし", "No session passes")}</p>;

  const live = passes.filter((p) => p.remainingCount > 0);
  const used = passes.filter((p) => p.remainingCount <= 0);

  return (
    <div className="space-y-1.5">
      {live.map((pass) => (
        <SessionPassItem key={pass.id} pass={pass} sessionPassPriceMap={sessionPassPriceMap} isAdmin={isAdmin} memberNames={memberNames} />
      ))}
      {used.length > 0 && (
        showUsed ? (
          used.map((pass) => (
            <SessionPassItem key={pass.id} pass={pass} sessionPassPriceMap={sessionPassPriceMap} isAdmin={isAdmin} memberNames={memberNames} />
          ))
        ) : (
          <button type="button" onClick={() => setShowUsed(true)}
            className="w-full text-left text-xs text-gray-500 hover:text-gray-700 px-3 py-2 rounded-xl border border-dashed border-gray-200">
            {tt(`使い切った回数券 ${used.length}枚を見る`, `Show ${used.length} used-up pass${used.length === 1 ? "" : "es"}`)}
          </button>
        )
      )}
    </div>
  );
}

/** 購入日の新しい順（いま使っている券が上に来る） */
function byPurchasedDesc(a: SessionPass, b: SessionPass) {
  return (b.purchasedAt ?? "").localeCompare(a.purchasedAt ?? "");
}

// ─── 顧客1人分 ────────────────────────────────────────
function CustomerGroup({ customer, plans, passes, planDefaults, sessionPassPriceMap, isAdmin, canAddPass, memberNames, defaultOpen }: {
  customer: Customer; plans: CustomerPlanRecord[]; passes: SessionPass[];
  planDefaults: PlanDefault[]; sessionPassPriceMap: SessionPassPriceMap; isAdmin: boolean; canAddPass: boolean; memberNames: MemberNames;
  defaultOpen?: boolean;
}) {
  const tt = makeT(useLang());
  const [expanded, setExpanded] = useState(!!defaultOpen);
  const [showAddPass, setShowAddPass] = useState(false);

  const totalRemaining = passes.reduce((s, p) => s + Math.max(0, p.remainingCount), 0);
  const latest = passes[0];

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <button onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition text-left">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-gray-900">{customer.fullName}</p>
            {customer.status === "inactive" && <span className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full">{tt("退会", "Left")}</span>}
            {customer.status === "lost" && <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">{tt("体験のみ", "Trial only")}</span>}
            {totalRemaining > 0 ? (
              <span className={cn(
                "inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold border",
                totalRemaining <= 2 ? "text-red-700 bg-red-50 border-red-200" : "text-amber-700 bg-amber-50 border-amber-200",
              )}>
                <Ticket size={10} /> {tt(`残り${totalRemaining}回`, `${totalRemaining} left`)}
              </span>
            ) : passes.length > 0 ? (
              <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{tt("使い切り", "Used up")}</span>
            ) : null}
          </div>
          <p className="text-xs text-gray-400 mt-0.5">
            {latest
              ? tt(
                  `最新 ${latest.totalCount}回券${latest.price != null ? ` ¥${latest.price.toLocaleString("ja-JP")}` : ""}・${latest.purchasedAt} 購入`,
                  `Latest: ${latest.totalCount}-session pass${latest.price != null ? ` ¥${latest.price.toLocaleString("ja-JP")}` : ""} · bought ${latest.purchasedAt}`,
                )
              : tt("回数券なし", "No session passes")}
          </p>
        </div>
        <div className="flex-shrink-0 text-gray-400">
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 px-4 pb-4 pt-3">
          <SessionPassList passes={passes} sessionPassPriceMap={sessionPassPriceMap} isAdmin={isAdmin} memberNames={memberNames} />
          {showAddPass ? (
            <div className="mt-2">
              <SessionPassForm customerId={customer.id} isAdmin={isAdmin} onClose={() => setShowAddPass(false)} />
            </div>
          ) : canAddPass && (
            // 回数券を足せるのは管理者と野口さん（2026-12-23 尚樹「あいみかおれ」）。直す・消すは管理者だけ
            <button onClick={() => setShowAddPass(true)}
              className="mt-2 flex items-center gap-1.5 text-xs text-amber-600 hover:text-amber-700 font-medium">
              <Plus size={13} /> {tt("回数券を追加", "Add session pass")}
            </button>
          )}

          {/* 月額プランはもう使わない。以前の記録がある人だけ、直せるように残す */}
          {plans.length > 0 && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <p className="text-[11px] font-semibold text-gray-400 mb-1">{tt("月額プラン（以前の記録）", "Monthly plan (old records)")}</p>
              {plans.map((p) => (
                <PlanItem key={p.id} record={p} customer={customer}
                  planDefaults={planDefaults} isAdmin={isAdmin} memberNames={memberNames} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 回数券を追加（顧客をえらんでから） ───────────────
function AddPassPanel({ customers, onClose, isAdmin }: {
  customers: Customer[]; onClose: () => void; isAdmin: boolean;
}) {
  const [customerId, setCustomerId] = useState("");
  const tt = makeT(useLang());
  return (
    <div className="bg-white rounded-2xl border-2 border-amber-300 p-4 mb-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5"><Ticket size={15} className="text-amber-500" /> {tt("回数券を追加", "Add session pass")}</p>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={tt("閉じる", "Close")}><X size={16} /></button>
      </div>
      <div>
        <p className="text-xs font-semibold text-gray-600 mb-1.5">{tt("顧客", "Client")}</p>
        <CustomerPicker customers={customers} value={customerId} onChange={setCustomerId} />
      </div>
      {customerId && (
        <SessionPassForm key={customerId} customerId={customerId} isAdmin={isAdmin} onClose={onClose} />
      )}
    </div>
  );
}

type Filter = "live" | "all";

// ─── メインコンポーネント ─────────────────────────────
export function PlansClient({ customers, plans, sessionPasses, planDefaults, sessionPassPriceMap, isAdmin, canAddPass = false, memberNames = {} }: {
  customers: Customer[]; plans: CustomerPlanRecord[]; sessionPasses: SessionPass[];
  planDefaults: PlanDefault[]; sessionPassPriceMap: SessionPassPriceMap; isAdmin: boolean; canAddPass?: boolean; memberNames?: MemberNames;
}) {
  const tt = makeT(useLang());
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("live");

  const grouped = useMemo(() => {
    const plansByCustomer = new Map<string, CustomerPlanRecord[]>();
    plans.forEach((p) => {
      if (!plansByCustomer.has(p.customerId)) plansByCustomer.set(p.customerId, []);
      plansByCustomer.get(p.customerId)!.push(p);
    });
    const passesByCustomer = new Map<string, SessionPass[]>();
    sessionPasses.forEach((p) => {
      if (!passesByCustomer.has(p.customerId)) passesByCustomer.set(p.customerId, []);
      passesByCustomer.get(p.customerId)!.push(p);
    });
    return customers.map((c) => {
      const passes = (passesByCustomer.get(c.id) ?? []).sort(byPurchasedDesc);
      return {
        customer: c,
        plans: (plansByCustomer.get(c.id) ?? []).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
        passes,
        remaining: passes.reduce((s, p) => s + Math.max(0, p.remainingCount), 0),
        lastPurchased: passes[0]?.purchasedAt ?? "",
      };
    });
  }, [customers, plans, sessionPasses]);

  const liveCount = grouped.filter((g) => g.remaining > 0).length;

  const filtered = useMemo(() => {
    const q = normalizeForSearch(search);
    const list = grouped.filter(({ customer, remaining }) => {
      if (q) {
        return [customer.fullName, customer.email ?? "", (customer.phoneNumber ?? "").replace(/\D/g, "")]
          .some((f) => normalizeForSearch(f).includes(q));
      }
      if (filter === "live") return remaining > 0;
      return !isGoneStatus(customer.status);   // 退会・体験のみの人は検索したときだけ
    });
    // 残っている人を上に（残り少ない＝次の券をすすめる人から）、次に最近買った人、最後に名前
    return list.sort((a, b) =>
      (b.remaining > 0 ? 1 : 0) - (a.remaining > 0 ? 1 : 0)
      || (a.remaining > 0 && b.remaining > 0 ? a.remaining - b.remaining : 0)
      || b.lastPurchased.localeCompare(a.lastPurchased)
      || a.customer.fullName.localeCompare(b.customer.fullName, "ja"));
  }, [grouped, search, filter]);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto pb-24">
      <PageTitle
        title={tt("回数券", "Session passes")}
        sub={tt(`残っている人 ${liveCount}名`, `${liveCount} clients with sessions left`)}
        right={canAddPass && !showAdd ? (
          <button onClick={() => setShowAdd(true)}
            className="hidden md:flex items-center gap-2 bg-gold-500 hover:bg-gold-600 text-white font-semibold px-4 py-2 rounded-xl text-sm transition">
            <Plus size={16} /> {tt("回数券を追加", "Add session pass")}
          </button>
        ) : undefined}
      />

      {showAdd && (
        <AddPassPanel customers={customers} isAdmin={isAdmin} onClose={() => setShowAdd(false)} />
      )}

      <div className="mb-3 relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          autoComplete="off" placeholder={tt("さがす（例：堀、田中）", "Search (e.g. Hori, Tanaka)")}
          className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-gray-300 text-[16px] md:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
      </div>

      {!search && (
        <div className={cn(tabsWrap, "mb-3")}>
          {([["live", tt(`残りあり ${liveCount}`, `Sessions left ${liveCount}`)], ["all", tt("すべて", "All")]] as const).map(([key, label]) => (
            <button key={key} onClick={() => setFilter(key)} className={tabButton(filter === key)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-gray-400 py-12">
          {search ? tt("見つかりません。字を減らすか、別の書き方で試してください", "Nothing found. Try fewer letters or a different spelling") : tt("回数券が残っている人はいません", "No one has sessions left")}
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map(({ customer, plans: ps, passes }) => (
            <CustomerGroup key={customer.id} canAddPass={canAddPass} customer={customer} plans={ps} passes={passes}
              planDefaults={planDefaults} sessionPassPriceMap={sessionPassPriceMap}
              isAdmin={isAdmin} memberNames={memberNames} defaultOpen={filtered.length === 1} />
          ))}
        </div>
      )}

      {canAddPass && !showAdd && (
        <button onClick={() => { setShowAdd(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          className="md:hidden fixed bottom-6 right-4 w-14 h-14 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white rounded-full shadow-lg shadow-amber-200 flex items-center justify-center transition z-30"
          aria-label={tt("回数券を追加", "Add session pass")}>
          <Plus size={26} />
        </button>
      )}
    </div>
  );
}
