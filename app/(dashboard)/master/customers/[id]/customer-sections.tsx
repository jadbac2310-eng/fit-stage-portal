"use client";

// 顧客の画面（/master/customers/[id]）で、その場で操作するところ（2026-12-23 尚樹
// 「顧客の情報を開いたら、入金・回数券・個人情報、お客さんのページ開いたら全部そこで一括管理できるように」）。
// 中身は今ある画面の部品をそのまま使う：
//   基本情報 = 顧客の一覧の編集フォーム（CustomerForm・updateCustomerAction）
//   回数券   = 回数券の画面の一覧と追加（SessionPassList・SessionPassForm）
//   入金     = 入金管理の行（PaymentRow・BulkPaymentForm）
// だれが何をできるかは、その部品と server action が今までどおり決める（この画面で広げない）。

import { useState } from "react";
import { Pencil, Plus, X } from "lucide-react";
import type { Customer } from "@/lib/customers-types";
import type { SessionPass } from "@/lib/session-passes-types";
import type { Receivable } from "@/lib/payments-types";
import { CustomerForm } from "../customers-client";
import { updateCustomerAction } from "../actions";
import { SessionPassList } from "@/app/(dashboard)/plans/plans-client";
import { SessionPassForm } from "@/app/(dashboard)/plans/session-pass-form";
import { PaymentRow, BulkPaymentForm } from "@/app/(dashboard)/admin/payments/payments-client";
import { useLang } from "@/components/i18n/lang-provider";
import { makeT } from "@/lib/i18n";

type MemberOpt = { id: string; name: string; role?: string };

function yen(n: number) { return `¥${Math.round(n).toLocaleString("ja-JP")}`; }

// ─── 基本情報 ─────────────────────────────────────────
export function InfoSection({
  customer, rows, canEdit, isAdmin, members, fctRates, allCustomers,
}: {
  /** 管理者でない人には、お金の項目を抜いたもの（lib/staff-view.ts の customersForStaff） */
  customer: Customer;
  /** 見るときの項目（サーバーで言葉にしたもの） */
  rows: [string, string][];
  /** 直せる人（管理者と受付の担当。updateCustomerAction の requireReception と同じ） */
  canEdit: boolean;
  isAdmin: boolean;
  members: MemberOpt[];
  fctRates: number[];
  /** 請求のまとめ先を選ぶのに使う（管理者だけ。ほかの人には空） */
  allCustomers: Customer[];
}) {
  const tt = makeT(useLang());
  const [editing, setEditing] = useState(false);

  if (editing) return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-bold text-gray-900">{tt("基本情報を直す", "Edit details")}</p>
        <button type="button" onClick={() => setEditing(false)} className="text-gray-400 hover:text-gray-600" aria-label={tt("閉じる", "Close")}>
          <X size={16} />
        </button>
      </div>
      <CustomerForm
        defaultValues={customer} isEdit members={members} fctRates={fctRates} allCustomers={allCustomers}
        onClose={() => setEditing(false)} action={updateCustomerAction.bind(null, customer.id)}
        submitLabel={tt("保存する", "Save")} limited={!isAdmin}
      />
    </div>
  );

  return (
    <div>
      {rows.length === 0
        ? <p className="text-sm text-gray-400">{tt("まだ入っていません。", "Nothing yet.")}</p>
        : (
          <dl className="divide-y divide-gray-100 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5">
                <dt className="text-xs text-gray-500 pt-0.5">{k}</dt>
                <dd className="text-gray-900 whitespace-pre-wrap [overflow-wrap:anywhere]">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      {canEdit && (
        <button type="button" onClick={() => setEditing(true)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg transition">
          <Pencil size={12} /> {tt("基本情報を直す", "Edit details")}
        </button>
      )}
    </div>
  );
}

// ─── 回数券 ───────────────────────────────────────────
export function PassesSection({
  customerId, passes, isAdmin, canAddPass = false, sessionPassPriceMap, memberNames,
}: {
  customerId: string;
  /** 管理者でない人には金額を抜いたもの（passesForStaff） */
  passes: SessionPass[];
  /** 管理者か。足すのはだれでも（管理者でない人はメニューから選ぶだけ）、直す・消すは管理者だけ */
  isAdmin: boolean;
  /** 回数券を足せるか（管理者と野口さん。2026-12-23） */
  canAddPass?: boolean;
  sessionPassPriceMap: Record<number, Record<number, number>>;
  memberNames: Record<string, string>;
}) {
  const tt = makeT(useLang());
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-2">
      <SessionPassList passes={passes} sessionPassPriceMap={sessionPassPriceMap} isAdmin={isAdmin} memberNames={memberNames} />
      {!canAddPass ? null : adding
        ? <SessionPassForm customerId={customerId} isAdmin={isAdmin} onClose={() => setAdding(false)} />
        : (
          <button type="button" onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-2 rounded-lg transition">
            <Plus size={13} /> {tt("回数券を追加", "Add session pass")}
          </button>
        )}
    </div>
  );
}

// ─── 入金 ─────────────────────────────────────────────
export function PaymentsSection({ receivables, canEdit }: {
  /** このお客さま（と、請求をこのお客さまにまとめている人）の直近12か月の売上 */
  receivables: Receivable[];
  /** 入金の記録を付けられるか（管理者）。野口さんは見るのと領収書だけ */
  canEdit: boolean;
}) {
  const tt = makeT(useLang());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [showPaid, setShowPaid] = useState(false);
  const unpaid = receivables.filter((r) => !r.payment);
  const paid = receivables.filter((r) => r.payment);
  const unpaidTotal = unpaid.reduce((s, r) => s + r.amount, 0);
  const paidTotal = paid.reduce((s, r) => s + (r.payment?.amount ?? r.amount), 0);
  // 入金済みは新しいものから3件。残りは押すと出す
  const paidShown = showPaid ? paid : paid.slice(0, 3);

  if (receivables.length === 0) {
    return <p className="text-sm text-gray-400">{tt("直近12か月の売上（回数券・入会金・体験・都度・月額）はありません。", "No sales in the last 12 months.")}</p>;
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-2.5">
          <p className="text-[11px] font-semibold text-amber-600">{tt("未入金", "Unpaid")}</p>
          <p className="text-base font-bold text-amber-700 tabular-nums">{yen(unpaidTotal)}</p>
          <p className="text-[10px] text-amber-500">{tt(`${unpaid.length}件`, `${unpaid.length} items`)}</p>
        </div>
        <div className="bg-green-50 border border-green-100 rounded-xl p-2.5">
          <p className="text-[11px] font-semibold text-green-600">{tt("入金済み", "Paid")}</p>
          <p className="text-base font-bold text-green-700 tabular-nums">{yen(paidTotal)}</p>
          <p className="text-[10px] text-green-500">{tt(`${paid.length}件`, `${paid.length} items`)}</p>
        </div>
      </div>

      {canEdit && unpaid.length > 1 && (bulkOpen
        ? <BulkPaymentForm items={unpaid} onClose={() => setBulkOpen(false)} />
        : (
          <button type="button" onClick={() => setBulkOpen(true)}
            className="w-full text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl py-2.5 transition">
            {tt(`未入金の${unpaid.length}件をまとめて入金済みにする`, `Mark all ${unpaid.length} unpaid as paid`)}
          </button>
        ))}

      {unpaid.map((r) => <PaymentRow key={`${r.sourceType}-${r.sourceId}`} item={r} canEdit={canEdit} />)}
      {paidShown.map((r) => <PaymentRow key={`${r.sourceType}-${r.sourceId}`} item={r} canEdit={canEdit} />)}
      {!showPaid && paid.length > paidShown.length && (
        <button type="button" onClick={() => setShowPaid(true)}
          className="w-full text-left text-xs text-gray-500 hover:text-gray-700 px-3 py-2 rounded-xl border border-dashed border-gray-200">
          {tt(`入金済みをすべて見る（あと${paid.length - paidShown.length}件）`, `Show all paid (${paid.length - paidShown.length} more)`)}
        </button>
      )}
      <p className="text-[11px] text-gray-400">
        {tt("直近12か月のぶんです。入金済みの行の「領収書」から、領収書のPDFを作れます。",
          "Last 12 months. Use “領収書” on a paid row to make a receipt PDF.")}
      </p>
    </div>
  );
}
