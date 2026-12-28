"use client";

import Link from "next/link";

import { normalizeTiers, tiersLabel } from "@/lib/session-tiers-types";
import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Plus, Pencil, Trash2, X, Search, User, Mail, Phone,
  MapPin, Calendar, StickyNote, ChevronDown,
} from "lucide-react";
import {
  Customer, CustomerStatus, CustomerType, STATUS_LABEL, CUSTOMER_TYPE_LABEL,
  FCT_SALES_VALUE, FCT_SALES_LABEL, isFctCustomer, isGoneStatus, INVOICE_SEND_BEFORE_END,
} from "@/lib/customers-types";
import { fctLessonPay, FCT_DEFAULT_RATE } from "@/lib/fct-types";
import {
  createCustomerAction, updateCustomerAction, deleteCustomerAction,
  updateCustomerStatusAction,
} from "./actions";
import { cn } from "@/lib/cn";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Spinner } from "@/components/ui/spinner";
import { CustomerPicker } from "@/components/ui/customer-picker";
import { PageTitle } from "@/components/ui/page-title";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT, type Lang } from "@/lib/i18n";

type MemberOpt = { id: string; name: string; role?: string };

/** 画面に出すラベルの英語（データの値は日本語のまま） */
const STATUS_LABEL_EN: Record<CustomerStatus, string> = {
  trial: "Trial request", active: "Active", inactive: "Left", pending: "Under review", lost: "Trial only (didn't join)",
};
const CUSTOMER_TYPE_LABEL_EN: Record<CustomerType, string> = { individual: "Individual", corporate: "Company" };
function statusLabel(s: CustomerStatus, lang: Lang) {
  return lang === "en" ? STATUS_LABEL_EN[s] : STATUS_LABEL[s];
}
function typeLabel(c: CustomerType, lang: Lang) {
  return lang === "en" ? CUSTOMER_TYPE_LABEL_EN[c] : CUSTOMER_TYPE_LABEL[c];
}
/** 段階単価の説明（tiersLabel の英語） */
function tiersLabelEn(tiers: { fromCount: number; unitPrice: number }[]): string {
  const t = normalizeTiers(tiers);
  return t.map((cur, i) => {
    const next = t[i + 1];
    const yen = `¥${cur.unitPrice.toLocaleString("ja-JP")}`;
    if (next) return `Up to session ${next.fromCount - 1}: ${yen}`;
    return cur.fromCount === 1 ? `Every session: ${yen}` : `From session ${cur.fromCount}: ${yen}`;
  }).join(" / ");
}

// ─── バッジ ───────────────────────────────────────────
function statusColor(status: CustomerStatus) {
  return status === "trial"   ? "bg-purple-100 text-purple-700" :
         status === "active"  ? "bg-green-100 text-green-700"   :
         status === "pending" ? "bg-yellow-100 text-yellow-700" :
         status === "lost"    ? "bg-slate-100 text-slate-500"   :
                                "bg-gray-100 text-gray-500";
}

/** 登録日。「新しい順」で並べたとき、どこまでが今月かを見えるようにするために出す */
function regDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** FCT経由のお客さま。請求書を出さない・会場代がかからないので、一覧でひと目で分かるようにする */
function FctBadge() {
  return (
    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">
      FCT
    </span>
  );
}

export function StatusBadge({ status }: { status: CustomerStatus }) {
  const lang = useLang();
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium", statusColor(status))}>
      {statusLabel(status, lang)}
    </span>
  );
}

// ─── ステータス変更セレクト（管理者のみ） ─────────────
const STATUS_OPTIONS: CustomerStatus[] = ["trial", "pending", "active", "lost", "inactive"];

export function StatusSelect({ customerId, status }: { customerId: string; status: CustomerStatus }) {
  const router = useRouter();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const { locked: loading, run } = useSubmitLock();
  const [current, setCurrent] = useState(status);

  async function handleChange(next: CustomerStatus) {
    if (next === current) { setOpen(false); return; }
    await run(async () => {
      await updateCustomerStatusAction(customerId, next);
      router.refresh();
      setCurrent(next);
      setOpen(false);
    });
  }

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen(!open)}
        disabled={loading}
        className={cn(
          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition",
          statusColor(current),
          "hover:opacity-80 disabled:opacity-60"
        )}
      >
        {loading ? <Spinner size={10} /> : statusLabel(current, lang)}
        <ChevronDown size={10} className="flex-shrink-0" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-28">
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s}
                onClick={() => handleChange(s)}
                className={cn(
                  "w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2",
                  s === current && "font-semibold"
                )}
              >
                <span className={cn("inline-block w-1.5 h-1.5 rounded-full flex-shrink-0",
                  s === "trial"   ? "bg-purple-400" :
                  s === "active"  ? "bg-green-400"  :
                  s === "pending" ? "bg-yellow-400" :
                  s === "lost"    ? "bg-slate-300"  : "bg-gray-400"
                )} />
                {statusLabel(s, lang)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── フォーム ─────────────────────────────────────────
export function CustomerForm({
  defaultValues,
  isEdit = false,
  members,
  fctRates = [FCT_DEFAULT_RATE],
  allCustomers = [],
  onClose,
  action,
  submitLabel,
  limited = false,
}: {
  /** 受付の担当（サム・野口）が開くとき。単価・顧客区分・請求設定を出さない（サーバーでも今の値のまま） */
  limited?: boolean;
  defaultValues?: Partial<Customer>;
  isEdit?: boolean;
  members: MemberOpt[];
  /** FCT店舗にある歩合率（%）。FCTのお客さまの見込み額を出すのに使う */
  fctRates?: number[];
  allCustomers?: Customer[];
  onClose: () => void;
  action: (fd: FormData) => Promise<{ ok: boolean; error?: string } | void>;
  submitLabel: string;
}) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const { locked: loading, run } = useSubmitLock();
  const [error, setError] = useState("");
  // まとめ先を選ぶと、その顧客あての請求書は作られない（まとめ先の請求書に合算される）。
  // 宛名・締日・送付日・支払期限はすべてまとめ先のものが使われるので、入力欄ごと隠す。
  const [billingTo, setBillingTo] = useState(defaultValues?.billingToCustomerId ?? "");
  // 段階単価（「4回目まで9,200円、5回目から9,000円」など）。請求まとめ先に設定する
  const [tiers, setTiers] = useState<{ fromCount: number; unitPrice: number }[]>(
    () => normalizeTiers(defaultValues?.sessionTiers),
  );
  const billerName = allCustomers.find((c) => c.id === billingTo)?.fullName ?? tt("まとめ先の顧客", "the billing client");
  // 担当営業は「自社の営業」か「FCT」のどちらか。FCTのお客さまは請求書を出さないので請求設定も要らない。
  const [sales, setSales] = useState(
    isFctCustomer(defaultValues) ? FCT_SALES_VALUE : (defaultValues?.salesMemberId ?? "")
  );
  const isFct = sales === FCT_SALES_VALUE;
  // FCTのお客さまは「お客さまの単価」を入れてもらい、FCTから入る額はこちらで計算して見せる
  const [price, setPrice] = useState(defaultValues?.singleSessionPrice?.toString() ?? "");
  const [englishOn, setEnglishOn] = useState(!!defaultValues?.englishPriceFrom);
  // 歩合率は会場（FCT店舗）で決まるので、ある率ぶんだけ見込みを並べる
  const fctPays = isFct
    ? fctRates.map((rate) => ({ rate, pay: fctLessonPay(parseInt(price, 10) || null, rate) }))
             .filter((x) => x.pay > 0)
    : [];

  async function handleSubmit(fd: FormData) {
    setError("");
    await run(async () => {
      try {
        const res = await action(fd);
        if (res && res.ok === false) {
          setError(res.error || tt("エラーが発生しました", "Something went wrong"));
          return;
        }
        router.refresh();
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : tt("エラーが発生しました", "Something went wrong"));
      }
    });
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5";

  return (
    <form action={handleSubmit} className="space-y-4">
      {/* 氏名 */}
      <div>
        <label className={labelClass}>
          <User size={12} /> {tt("氏名", "Name")} <span className="text-red-500">*</span>
        </label>
        <input
          name="fullName"
          required
          autoFocus
          defaultValue={defaultValues?.fullName}
          placeholder={tt("山田 太郎", "Taro Yamada")}
          className={inputClass}
        />
      </div>

      {/* メールアドレス */}
      <div>
        <label className={labelClass}>
          <Mail size={12} /> {tt("メールアドレス", "Email")}
        </label>
        <input
          name="email"
          type="email"
          defaultValue={defaultValues?.email}
          placeholder="example@email.com"
          className={inputClass}
        />
      </div>

      {/* 生年月日 */}
      <div>
        <label className={labelClass}>
          <Calendar size={12} /> {tt("生年月日", "Date of birth")}
        </label>
        <input
          name="dateOfBirth"
          type="date"
          defaultValue={defaultValues?.dateOfBirth}
          className={inputClass}
        />
      </div>

      {/* 住所 */}
      <div>
        <label className={labelClass}>
          <MapPin size={12} /> {tt("住所", "Address")}
        </label>
        <input
          name="address"
          defaultValue={defaultValues?.address}
          placeholder={tt("東京都渋谷区...", "e.g. Toyonaka, Osaka...")}
          className={inputClass}
        />
      </div>

      {/* 電話番号 */}
      <div>
        <label className={labelClass}>
          <Phone size={12} /> {tt("電話番号", "Phone")}
        </label>
        <input
          name="phoneNumber"
          type="tel"
          defaultValue={defaultValues?.phoneNumber}
          placeholder="090-0000-0000"
          className={inputClass}
        />
      </div>

      {/* 利用開始希望日 */}
      <div>
        <label className={labelClass}>
          <Calendar size={12} /> {tt("利用開始希望日", "Preferred start date")}
        </label>
        <input
          name="desiredStartDate"
          type="date"
          defaultValue={defaultValues?.desiredStartDate}
          className={inputClass}
        />
      </div>

      {/* 担当営業 */}
      <div>
        <label className={labelClass}>
          <User size={12} /> {tt("担当営業", "Sales rep")}
        </label>
        <select
          name="salesMemberId"
          value={sales}
          onChange={(e) => setSales(e.target.value)}
          className={inputClass}
        >
          <option value="">{tt("未設定", "Not set")}</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.name}{m.role ? tt(`（${m.role}）`, ` (${m.role})`) : ""}</option>
          ))}
          <option value={FCT_SALES_VALUE}>{tt(FCT_SALES_LABEL, "FCT (First Class Trainers)")}</option>
        </select>
        {isFct && (
          <div className="text-xs text-blue-700 bg-blue-50 rounded-lg p-2.5 mt-1.5 leading-relaxed">
            {tt("FCT経由のお客さまとして扱います。", "This client comes through FCT.")}
            {lang === "en" ? (
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                <li>FCT studio fee is <span className="font-semibold">¥0</span> (no rental cost)</li>
                <li><span className="font-semibold">No invoice</span> is made for this client (FCT pays us)</li>
                <li>Sales are <span className="font-semibold">calculated automatically</span>: price excl. tax × FCT studio commission rate</li>
                <li>No sales commission or signing bonus for our own staff</li>
              </ul>
            ) : (
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li>FCT店舗の利用料は <span className="font-semibold">0円</span>（レンタル代はかかりません）</li>
              <li>このお客さまへの<span className="font-semibold">請求書は作りません</span>（FCTから入るため）</li>
              <li>売上は「単価の税抜 × FCT店舗の歩合率」で<span className="font-semibold">自動計算</span>します</li>
              <li>自社の営業歩合・成約ボーナスは付きません</li>
            </ul>
            )}
          </div>
        )}
      </div>

      {/* レッスンの基本の長さ（2026-12-07 尚樹「大阪西電設は基本90分」）。レッスン登録の終了の初期値になる */}
      <div>
        <label className={labelClass}>
          <StickyNote size={12} /> {tt("レッスンの基本の長さ", "Usual lesson length")}
        </label>
        <select name="lessonMinutes" defaultValue={defaultValues?.lessonMinutes?.toString() ?? ""} className={inputClass}>
          <option value="">{tt("60分（ふつう）", "60 min (standard)")}</option>
          {[30, 90].map((m) => <option key={m} value={m}>{tt(`${m}分`, `${m} min`)}</option>)}
          {defaultValues?.lessonMinutes && ![30, 90].includes(defaultValues.lessonMinutes) && (
            <option value={defaultValues.lessonMinutes}>{tt(`${defaultValues.lessonMinutes}分`, `${defaultValues.lessonMinutes} min`)}</option>
          )}
        </select>
        <p className="text-xs text-gray-400 mt-1">{tt("レッスンを登録するとき、終了の時刻がこの長さで入ります（その回だけ変えることもできます）。", "When adding a lesson, the end time is set by this length (you can change it per lesson).")}</p>
      </div>

      {/* 英語の出張の料金（2026-12-18〜）。チェックした日（または入れた日）以降の出張の体験・単発を 11,000円で計算する */}
      {!isFct && (
        <div>
          <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <input
              type="checkbox"
              name="englishPrice"
              checked={englishOn}
              onChange={(e) => setEnglishOn(e.target.checked)}
              className="h-4 w-4"
            />
            {tt("英語で受けるお客さま（英語の出張の料金）", "Trains in English (English on-site price)")}
          </label>
          {englishOn && (
            <div className="mt-1.5">
              <label className={labelClass}>{tt("英語の料金を使い始める日", "English price starts on")}</label>
              <input
                name="englishPriceFrom"
                type="date"
                defaultValue={defaultValues?.englishPriceFrom ?? ""}
                className={inputClass}
              />
            </div>
          )}
          <p className="text-xs text-gray-400 mt-1">
            {tt(
              "この日以降の出張の体験・単発を、1名60分 11,000円（体験2名は15,000円）で計算します。新しいお客さまは今日（空のままで今日）、今いるお客さまは 2027-03-01 を入れてください。回数券は、売るときの金額で決まります。",
              "On-site trials and single sessions from this date are priced at ¥11,000 per 60 min (pair trial ¥15,000). New clients: today (leave empty for today). Existing clients: 2027-03-01. Packs use the price entered when sold.",
            )}
          </p>
        </div>
      )}

      {!limited && (<>
      {/* 都度単価。FCTのお客さまも「お客さまが払う単価」を入れる（売上はそこから自動計算） */}
      <div>
        <label className={labelClass}>
          <StickyNote size={12} /> {isFct ? tt("お客さまの1回の単価（税込）", "Client's price per session (incl. tax)") : tt("都度単価（税込）", "Price per session (incl. tax)")}
        </label>
        <input
          name="singleSessionPrice"
          type="number"
          min="0"
          step="1"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={isFct ? tt("例: 8700", "e.g. 8700") : tt("例: 9900", "e.g. 9900")}
          className={inputClass}
        />
        {isFct ? (
          <>
            <p className="text-xs text-gray-400 mt-1">
              {tt("このお客さまがFCTに払っている1回の単価。ここから自動で売上を計算します（割り算は不要です）。", "The price this client pays FCT per session. Sales are calculated from it automatically (no need to divide).")}
            </p>
            {fctPays.length > 0 && (
              <div className="text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-2 mt-1.5 space-y-0.5">
                <p className="font-semibold">{tt("FCTから入る額（1回あたり）", "Amount from FCT (per session)")}</p>
                {fctPays.map(({ rate, pay }) => (
                  <p key={rate}>
                    {lang === "en" ? `Studio at ${rate}% commission → ` : `歩合${rate}%の店舗 → `}<span className="font-bold">¥{pay.toLocaleString("ja-JP")}</span>
                  </p>
                ))}
                <p className="text-emerald-600">{tt("どれになるかは、レッスンで選んだFCT店舗で決まります。", "Which one applies depends on the FCT studio chosen for the lesson.")}</p>
              </div>
            )}
          </>
        ) : (
          <p className="text-xs text-gray-400 mt-1">
            {tt("この顧客の「都度」レッスン1回あたりの単価（売上計算に使用）", "Price per pay-per-session lesson for this client (used for sales)")}
          </p>
        )}
      </div>

      {/* 個人/法人 */}
      <div>
        <label className={labelClass}>
          <User size={12} /> {tt("顧客区分", "Client type")} <span className="text-red-500">*</span>
        </label>
        <div className="flex gap-2">
          {(["individual", "corporate"] as CustomerType[]).map((t) => (
            <label key={t} className="flex-1 flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="customerType"
                value={t}
                defaultChecked={(defaultValues?.customerType ?? "individual") === t}
                className="accent-blue-600"
              />
              <span className="text-sm">{typeLabel(t, lang)}</span>
            </label>
          ))}
        </div>
      </div>

      {/* 請求設定（FCTのお客さまは請求書を出さないので丸ごと隠す。設定値は消えないよう持っておく） */}
      {isFct ? (
        <>
          <p className="text-xs text-gray-400">
            {tt("FCTのお客さまなので請求設定は使いません（請求書はFCT分として作られません）。", "FCT client, so billing settings are not used (no invoice is made).")}
          </p>
          <input type="hidden" name="billingToCustomerId" defaultValue={defaultValues?.billingToCustomerId ?? ""} />
          <input type="hidden" name="billingName"      defaultValue={defaultValues?.billingName ?? ""} />
          <input type="hidden" name="sessionTiers"      defaultValue={JSON.stringify(normalizeTiers(defaultValues?.sessionTiers))} />
          <input type="hidden" name="billingCutoffDay" defaultValue={defaultValues?.billingCutoffDay?.toString() ?? ""} />
          <input type="hidden" name="invoiceSendDay"   defaultValue={defaultValues?.invoiceSendDay?.toString() ?? ""} />
          <input type="hidden" name="paymentDueMonth"  defaultValue={defaultValues?.paymentDueMonth ?? "next"} />
          <input type="hidden" name="paymentDueDay"    defaultValue={defaultValues?.paymentDueDay?.toString() ?? ""} />
        </>
      ) : (
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 space-y-3">
        <p className="text-xs font-bold text-gray-500">{tt("請求設定", "Billing")}</p>
        <div>
          <label className={labelClass}>{tt("請求まとめ先（任意）", "Bill to another client (optional)")}</label>
          <CustomerPicker
            customers={allCustomers} name="billingToCustomerId" value={billingTo} onChange={setBillingTo}
            emptyOption={{ value: "", label: tt("まとめない（この顧客に請求）", "None (bill this client)") }}
            excludeIds={defaultValues?.id ? [defaultValues.id] : undefined}
          />
          <p className="text-xs text-gray-400 mt-1">{tt("この顧客の請求を別の顧客の請求書に合算します", "Adds this client's charges to another client's invoice")}</p>
        </div>

        {billingTo ? (
          <>
            <p className="text-xs text-blue-700 bg-blue-50 rounded-lg p-2.5 leading-relaxed">
              {lang === "en" ? (
                <>Charges go on <span className="font-semibold">{billerName}</span>&apos;s invoice. Name, cutoff day, send day and due date come from {billerName}&apos;s settings, so nothing is needed here.</>
              ) : (
                <>
              請求は <span className="font-semibold">{billerName}</span> の請求書にまとめられます。
              宛名・締日・送付日・支払期限は {billerName} の設定を使うので、ここでの入力は要りません。
                </>
              )}
            </p>
            {/* まとめをやめたときに元の設定が消えないよう、値はそのまま持っておく */}
            <input type="hidden" name="billingName"      defaultValue={defaultValues?.billingName ?? ""} />
            <input type="hidden" name="sessionTiers"      defaultValue={JSON.stringify(normalizeTiers(defaultValues?.sessionTiers))} />
            <input type="hidden" name="billingCutoffDay" defaultValue={defaultValues?.billingCutoffDay?.toString() ?? ""} />
            <input type="hidden" name="invoiceSendDay"   defaultValue={defaultValues?.invoiceSendDay?.toString() ?? ""} />
            <input type="hidden" name="paymentDueMonth"  defaultValue={defaultValues?.paymentDueMonth ?? "next"} />
            <input type="hidden" name="paymentDueDay"    defaultValue={defaultValues?.paymentDueDay?.toString() ?? ""} />
            <input type="hidden" name="invoiceTaxExcluded" defaultValue={defaultValues?.invoiceTaxExcluded ? "on" : ""} />
            <input type="hidden" name="billingContactName" defaultValue={defaultValues?.billingContactName ?? ""} />
          </>
        ) : (
          <>
          <div>
            <label className={labelClass}>{tt("請求宛名（任意）", "Invoice name (optional)")}</label>
            <input
              name="billingName"
              defaultValue={defaultValues?.billingName ?? ""}
              placeholder={tt("未設定なら氏名を使用", "Uses the client name if empty")}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{tt("請求メールの宛名（ご担当者名・任意）", "Contact name for invoice email (optional)")}</label>
            <input
              name="billingContactName"
              defaultValue={defaultValues?.billingContactName ?? ""}
              placeholder={tt("例: 川﨑 征喜（未設定なら「ご担当者様」）", "e.g. contact person (default: ご担当者様)")}
              className={inputClass}
            />
            <p className="text-xs text-gray-400 mt-1">{tt("請求書の「メール文」で「〇〇 様」として使います。", "Used as \"〇〇 様\" in the invoice email text.")}</p>
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="invoiceTaxExcluded"
              defaultChecked={defaultValues?.invoiceTaxExcluded ?? false}
              className="mt-1"
            />
            <span className="text-sm text-gray-700">
              {tt("請求書の明細を税抜で出す", "Show invoice lines excluding tax")}
              <span className="block text-xs text-gray-400">{tt("法人向け。1回あたりを税抜単価（例 ¥9,091）で並べ、最後に 税抜合計・消費税・税込合計 を出します。", "For companies. Lists each session at the price excl. tax (e.g. ¥9,091), then shows subtotal, tax and total.")}</span>
            </span>
          </label>
          {/* 段階単価。「この請求先にまとめた人数の合計で、◯回目から単価が変わる」契約に使う。
              例) 井上塗装店＝2名合わせて4回目まで9,200円、5回目から9,000円 */}
          <div>
            <label className={labelClass}>{tt("段階単価（任意）", "Tiered pricing (optional)")}</label>
            <input type="hidden" name="sessionTiers" value={JSON.stringify(tiers)} />
            {tiers.length === 0 ? (
              <p className="text-xs text-gray-400">
                {tt("設定なし（都度単価をそのまま使います）", "None (uses the price per session)")}
              </p>
            ) : (
              <div className="space-y-1.5">
                {tiers.map((t, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <input
                      type="number" min="1" value={t.fromCount}
                      onChange={(e) => setTiers((rows) => rows.map((r, j) =>
                        j === i ? { ...r, fromCount: parseInt(e.target.value, 10) || 1 } : r))}
                      className={`${inputClass} w-20`}
                      aria-label={lang === "en" ? `Tier ${i + 1} start session` : `${i + 1}段目の開始回数`}
                    />
                    <span className="text-xs text-gray-500 flex-shrink-0">{tt("回目から", "th session on")}</span>
                    <input
                      type="number" min="0" step="100" value={t.unitPrice}
                      onChange={(e) => setTiers((rows) => rows.map((r, j) =>
                        j === i ? { ...r, unitPrice: parseInt(e.target.value, 10) || 0 } : r))}
                      className={`${inputClass} w-28`}
                      aria-label={lang === "en" ? `Tier ${i + 1} price` : `${i + 1}段目の単価`}
                    />
                    <span className="text-xs text-gray-500 flex-shrink-0">{tt("円", "yen")}</span>
                    <button
                      type="button"
                      onClick={() => setTiers((rows) => rows.filter((_, j) => j !== i))}
                      className="ml-auto text-xs text-gray-400 hover:text-red-500 px-1.5 py-1"
                    >{tt("削除", "Delete")}</button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setTiers((rows) => [
                ...rows,
                { fromCount: rows.length === 0 ? 1 : (rows[rows.length - 1]?.fromCount ?? 0) + 4, unitPrice: 0 },
              ])}
              className="mt-1.5 text-xs font-semibold text-blue-600 hover:underline"
            >{tt("＋ 段を追加", "+ Add tier")}</button>
            {tiers.length > 0 && (
              <p className="text-xs text-blue-700 bg-blue-50 rounded-lg p-2 mt-1.5 leading-relaxed">
                {lang === "en" ? tiersLabelEn(tiers) : tiersLabel(tiers)}
                <br />
                {tt("この請求先にまとめたお客さま全員の合計回数で数えます（締日の期間ごとに数え直し）。", "Counts the total sessions of all clients billed here (resets each billing period).")}
              </p>
            )}
          </div>
          <div>
            <label className={labelClass}>{tt("請求の締日", "Billing cutoff day")}</label>
            <select
              name="billingCutoffDay"
              defaultValue={defaultValues?.billingCutoffDay?.toString() ?? ""}
              className={inputClass}
            >
              <option value="">{tt("月末締め（暦の月どおり）", "End of month (calendar month)")}</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{lang === "en" ? `Day ${d} of each month` : `毎月${d}日締め`}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">
              {tt("例：20日締めにすると、10月分の請求は 9/21〜10/20 のレッスンが対象になります", "e.g. With day 20, the October invoice covers lessons from 9/21 to 10/20")}
            </p>
          </div>
          <div>
            <label className={labelClass}>{tt("請求書の送付日", "Invoice send day")}</label>
            <select
              name="invoiceSendDay"
              defaultValue={defaultValues?.invoiceSendDay?.toString() ?? ""}
              className={inputClass}
            >
              <option value="">{tt("決まりなし（リマインドしない）", "Not fixed (no reminder)")}</option>
              {INVOICE_SEND_BEFORE_END.map((n) => (
                <option key={-n} value={-n}>{lang === "en" ? `${n} day${n > 1 ? "s" : ""} before month end` : `月末の${n}日前`}</option>
              ))}
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{lang === "en" ? `Day ${d} of each month` : `毎月${d}日`}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">{tt("設定すると、その日の朝にLINEで「送付日です」とお知らせします。当月末払いの請求先は「月末の3日前」のように、月末から数えて決められます", "If set, you get a LINE reminder that morning. For customers who pay by month end, pick a day counted back from month end.")}</p>
          </div>
          <div>
            <label className={labelClass}>{tt("支払期限", "Payment due")}</label>
            <div className="flex gap-2">
              <select
                name="paymentDueMonth"
                defaultValue={defaultValues?.paymentDueMonth ?? "next"}
                className={inputClass}
              >
                <option value="next">{tt("翌月", "Next month")}</option>
                <option value="next2">{tt("翌々月", "Month after next")}</option>
                <option value="same">{tt("当月", "Same month")}</option>
              </select>
              <select
                name="paymentDueDay"
                defaultValue={defaultValues?.paymentDueDay?.toString() ?? ""}
                className={inputClass}
              >
                <option value="">{tt("末日", "Last day")}</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{lang === "en" ? `Day ${d}` : `${d}日`}</option>
                ))}
              </select>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              {tt("請求書の支払期限に使います（既定は翌月末。「月末締め・翌々月10日払い」なら 翌々月＋10日）。月ごとに違う期限にしたいときは、請求書の画面で個別に変えられます。", "Used as the invoice due date (default: end of next month; for \"pay on the 10th, two months later\" choose Month after next + Day 10). You can change it per invoice on the invoice screen.")}
            </p>
          </div>
          </>
        )}
      </div>
      )}

      </>)}

      {/* メモ */}
      <div>
        <label className={labelClass}>
          <StickyNote size={12} /> {tt("メモ", "Notes")}
        </label>
        <textarea
          name="note"
          defaultValue={defaultValues?.note}
          rows={2}
          placeholder={tt("備考など（任意）", "Any notes (optional)")}
          className={cn(inputClass, "resize-none")}
        />
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
        >
          {tt("キャンセル", "Cancel")}
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
        >
          {loading && <Spinner size={14} />}
          {loading ? tt("保存中...", "Saving...") : submitLabel}
        </button>
      </div>
    </form>
  );
}

// ─── 顧客行（テーブル） ───────────────────────────────
function CustomerRow({ customer, isAdmin, canEdit = isAdmin, members, fctRates, allCustomers }: { customer: Customer; isAdmin: boolean; canEdit?: boolean; members: MemberOpt[]; fctRates: number[]; allCustomers: Customer[] }) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const boundUpdate = updateCustomerAction.bind(null, customer.id);

  async function handleDelete() {
    if (deleting) return;
    if (!confirm(lang === "en" ? `Delete "${customer.fullName}"?` : `「${customer.fullName}」を削除しますか？`)) return;
    runDelete(async () => {
      await deleteCustomerAction(customer.id);
      router.refresh();
    });
  }

  if (mode === "edit") return (
    <tr>
      <td colSpan={5} className="px-4 py-3">
        <div className="bg-white rounded-2xl border-2 border-blue-400 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-bold text-gray-900">{tt("顧客を編集", "Edit client")}</p>
            <button onClick={() => setMode("view")} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
          </div>
          <CustomerForm defaultValues={customer} isEdit members={members} fctRates={fctRates} allCustomers={allCustomers} onClose={() => setMode("view")} action={boundUpdate} submitLabel={tt("保存する", "Save")} limited={!isAdmin} />
        </div>
      </td>
    </tr>
  );

  return (
    <tr className="hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-0">
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <Link href={`/master/customers/${customer.id}`} className="text-sm font-semibold text-gray-900 underline decoration-gray-300 underline-offset-2 hover:text-blue-700">{customer.fullName}</Link>
          <span className={cn(
            "text-[10px] font-medium px-1.5 py-0.5 rounded-full",
            customer.customerType === "corporate"
              ? "bg-blue-100 text-blue-700"
              : "bg-gray-100 text-gray-600"
          )}>
            {typeLabel(customer.customerType, lang)}
          </span>
          {isFctCustomer(customer) && <FctBadge />}
        </div>
        <p className="text-xs text-gray-400 mt-0.5">{customer.email}</p>
        <p className="text-[11px] text-gray-400 mt-0.5">{tt("登録", "Added")} {regDate(customer.createdAt) || "—"}</p>
      </td>
      <td className="px-4 py-3">
        <p className="text-xs text-gray-600">{customer.phoneNumber}</p>
      </td>
      <td className="px-4 py-3">
        {canEdit
          ? <StatusSelect customerId={customer.id} status={customer.status} />
          : <StatusBadge status={customer.status} />}
      </td>
      <td className="px-4 py-3">
        <p className="text-xs text-gray-600">{customer.desiredStartDate}</p>
      </td>
      <td className="px-4 py-3">
        {canEdit && (
          <div className="flex items-center gap-1.5 justify-end">
            <button onClick={() => setMode("edit")}
              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition">
              <Pencil size={13} />
            </button>
            {isAdmin && (
              <button onClick={handleDelete} disabled={deleting}
                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition disabled:opacity-50">
                {deleting ? <Spinner size={13} /> : <Trash2 size={13} />}
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

// ─── 顧客カード（モバイル） ───────────────────────────
function CustomerCard({ customer, isAdmin, canEdit = isAdmin, members, fctRates, allCustomers }: { customer: Customer; isAdmin: boolean; canEdit?: boolean; members: MemberOpt[]; fctRates: number[]; allCustomers: Customer[] }) {
  const router = useRouter();
  const lang = useLang();
  const tt = makeT(lang);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const { locked: deleting, run: runDelete } = useSubmitLock();
  const boundUpdate = updateCustomerAction.bind(null, customer.id);

  async function handleDelete() {
    if (deleting) return;
    if (!confirm(lang === "en" ? `Delete "${customer.fullName}"?` : `「${customer.fullName}」を削除しますか？`)) return;
    runDelete(async () => {
      await deleteCustomerAction(customer.id);
      router.refresh();
    });
  }

  if (mode === "edit") return (
    <div className="bg-white rounded-2xl border-2 border-blue-400 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-bold text-gray-900">{tt("顧客を編集", "Edit client")}</p>
        <button onClick={() => setMode("view")} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
      </div>
      <CustomerForm defaultValues={customer} isEdit members={members} fctRates={fctRates} allCustomers={allCustomers} onClose={() => setMode("view")} action={boundUpdate} submitLabel={tt("保存する", "Save")} limited={!isAdmin} />
    </div>
  );

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <Link href={`/master/customers/${customer.id}`} className="text-sm font-bold text-gray-900 underline decoration-gray-300 underline-offset-2 hover:text-blue-700">{customer.fullName}</Link>
            <span className={cn(
              "text-[10px] font-medium px-1.5 py-0.5 rounded-full",
              customer.customerType === "corporate"
                ? "bg-blue-100 text-blue-700"
                : "bg-gray-100 text-gray-600"
            )}>
              {typeLabel(customer.customerType, lang)}
            </span>
            {isFctCustomer(customer) && <FctBadge />}
          </div>
          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
            <Mail size={10} className="flex-shrink-0" />{customer.email}
          </p>
          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
            <Phone size={10} className="flex-shrink-0" />{customer.phoneNumber}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">{tt("登録", "Added")} {regDate(customer.createdAt) || "—"}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {canEdit
            ? <StatusSelect customerId={customer.id} status={customer.status} />
            : <StatusBadge status={customer.status} />}
        </div>
      </div>

      {canEdit && (
        <div className="flex items-center justify-end mt-3 pt-3 border-t border-gray-100">
          <div className="flex gap-2">
            <button onClick={() => setMode("edit")}
              className="flex items-center gap-1 text-xs text-gray-600 hover:text-blue-600 font-medium bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-300 px-2.5 py-1.5 rounded-lg transition">
              <Pencil size={11} /> {tt("編集", "Edit")}
            </button>
            {isAdmin && (
              <button onClick={handleDelete} disabled={deleting}
                className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 disabled:text-red-400 font-medium bg-red-50 hover:bg-red-100 border border-red-300 px-2.5 py-1.5 rounded-lg transition">
                {deleting ? <><Spinner size={11} /> {tt("削除中...", "Deleting...")}</> : <><Trash2 size={11} /> {tt("削除", "Delete")}</>}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── メインコンポーネント ─────────────────────────────
export function CustomersClient({ customers, isAdmin, canEdit = isAdmin, members, fctRates = [FCT_DEFAULT_RATE] }: { customers: Customer[]; isAdmin: boolean; canEdit?: boolean; members: MemberOpt[]; fctRates?: number[] }) {
  const tt = makeT(useLang());
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState("");
  // 既定は「退会をのぞく」。人数が増えると、辞めた人が混ざって探しにくいため
  const [filterStatus, setFilterStatus] = useState<CustomerStatus | "" | "notInactive">("notInactive");
  const [sortBy, setSortBy] = useState<"name" | "newest">("name");
  // 法人だけ見たいことがある（請求まとめ先の確認など）
  const [filterType, setFilterType] = useState<"" | CustomerType>("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hit = (c: Customer) =>
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q) ||
      (c.phoneNumber ?? "").includes(q) ||
      (c.billingName ?? "").toLowerCase().includes(q) ||
      (c.note ?? "").toLowerCase().includes(q);

    const rows = customers.filter((c) => {
      const matchStatus =
        filterStatus === ""           ? true :
        filterStatus === "notInactive" ? !isGoneStatus(c.status) :
                                         c.status === filterStatus;
      const matchType = filterType === "" || c.customerType === filterType;
      return hit(c) && matchStatus && matchType;
    });

    // 名前順（あいうえお順）が既定。登録順だと目で追えないため
    return sortBy === "name"
      ? [...rows].sort((a, b) => a.fullName.localeCompare(b.fullName, "ja"))
      : [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [customers, search, filterStatus, filterType, sortBy]);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      {/* ヘッダー */}
      <PageTitle
        title={tt("顧客マスタ", "Clients")}
        sub={
          <>
            {tt(`${customers.length}名登録済み`, `${customers.length} registered`)}
          </>
        }
        right={
          canEdit && (
            <button
              onClick={() => setShowAdd(true)}
              className="hidden md:flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition"
            >
              <Plus size={16} /> {tt("顧客を追加", "Add client")}
            </button>
          )
        }
      />

      {/* 検索・フィルター */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off" placeholder={tt("氏名・メール・電話・メモで検索...", "Search name, email, phone, notes...")}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as CustomerStatus | "" | "notInactive")}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="notInactive">{tt("退会・体験のみをのぞく", "Hide left / trial-only")}</option>
          <option value="">{tt("全ステータス", "All statuses")}</option>
          <option value="trial">{tt("体験申し込み", "Trial request")}</option>
          <option value="active">{tt("在籍中", "Active")}</option>
          <option value="pending">{tt("審査中", "Under review")}</option>
          <option value="lost">{tt("体験のみ（入会せず）", "Trial only (didn't join)")}</option>
          <option value="inactive">{tt("退会", "Left")}</option>
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as "" | CustomerType)}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="">{tt("個人・法人すべて", "Individuals and companies")}</option>
          <option value="corporate">{tt("法人だけ", "Companies only")}</option>
          <option value="individual">{tt("個人だけ", "Individuals only")}</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "name" | "newest")}
          className="px-3.5 py-2 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="name">{tt("名前順", "By name")}</option>
          <option value="newest">{tt("新しい順", "Newest first")}</option>
        </select>
      </div>

      <p className="text-xs text-gray-400 mb-2 px-1">
        {tt(`${filtered.length}名を表示中（全${customers.length}名）`, `Showing ${filtered.length} of ${customers.length}`)}
        {filterType === "corporate" && tt("・法人のみ", " · companies only")}
        {filterType === "individual" && tt("・個人のみ", " · individuals only")}
      </p>

      {/* 追加フォーム（デスクトップ） */}
      {showAdd && (
        <div className="hidden md:block bg-white rounded-2xl border-2 border-blue-400 p-5 mb-4 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-bold text-gray-900">{tt("新しい顧客", "New client")}</p>
            <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600">
              <X size={16} />
            </button>
          </div>
          <CustomerForm
            members={members}
            fctRates={fctRates}
            allCustomers={customers}
            onClose={() => setShowAdd(false)}
            action={createCustomerAction}
            submitLabel={tt("追加する", "Add")}
            limited={!isAdmin}
          />
        </div>
      )}

      {/* 空状態 */}
      {customers.length === 0 && !showAdd ? (
        <div className="text-center py-16">
          <p className="text-4xl mb-3">👤</p>
          <p className="text-sm font-semibold text-gray-600">{tt("顧客が登録されていません", "No clients yet")}</p>
          <p className="text-xs text-gray-400 mt-1">{tt("最初の顧客を追加しましょう", "Add your first client")}</p>
          {canEdit && (
            <button
              onClick={() => setShowAdd(true)}
              className="mt-5 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
            >
              <Plus size={15} /> {tt("顧客を追加", "Add client")}
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-gray-500">{tt("該当する顧客が見つかりません", "No matching clients")}</p>
        </div>
      ) : (
        <>
          {/* デスクトップ：テーブル */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{tt("氏名 / メール", "Name / Email")}</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{tt("電話番号", "Phone")}</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{tt("ステータス", "Status")}</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{tt("開始日", "Start date")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <CustomerRow key={c.id} customer={c} isAdmin={isAdmin} canEdit={canEdit} members={members} fctRates={fctRates} allCustomers={customers} />
                ))}
              </tbody>
            </table>
          </div>

          {/* モバイル：カード */}
          <div className="md:hidden space-y-2">
            {filtered.map((c) => (
              <CustomerCard key={c.id} customer={c} isAdmin={isAdmin} canEdit={canEdit} members={members} fctRates={fctRates} allCustomers={customers} />
            ))}
          </div>
        </>
      )}

      {/* FAB（モバイル） */}
      {canEdit && (
        <button
          onClick={() => setShowAdd(true)}
          className="md:hidden fixed bottom-6 right-4 w-14 h-14 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-full shadow-lg shadow-blue-200 flex items-center justify-center transition z-30"
          aria-label={tt("顧客を追加", "Add client")}
        >
          <Plus size={26} />
        </button>
      )}

      {showAdd && (
        <BottomSheet title={tt("新しい顧客", "New client")} onClose={() => setShowAdd(false)} scrollable>
          <CustomerForm
            members={members}
            fctRates={fctRates}
            allCustomers={customers}
            onClose={() => setShowAdd(false)}
            action={createCustomerAction}
            submitLabel={tt("追加する", "Add")}
            limited={!isAdmin}
          />
        </BottomSheet>
      )}
    </div>
  );
}
