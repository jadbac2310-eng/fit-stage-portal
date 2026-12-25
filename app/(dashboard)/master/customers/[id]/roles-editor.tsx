"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setAcquirerAction, setCoordinatorAction, deleteCoordinatorAction } from "./roles-actions";

/** お客様の「獲得者」「お客さま担当」（コードの名前は coordinator のまま）（2027年1月からの報酬）。代表だけが変えられる。ほかの管理者は見るだけ */
export function RolesEditor({
  customerId, members, acquirerMemberId, coordinators, canEdit, defaultMonth, en,
}: {
  customerId: string;
  members: { id: string; name: string }[];
  acquirerMemberId: string | null;
  coordinators: { id: string; memberId: string | null; startMonth: string }[];
  canEdit: boolean;
  defaultMonth: string;
  en: boolean;
}) {
  const t = (ja: string, e: string) => (en ? e : ja);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [coordMember, setCoordMember] = useState("");
  const [coordMonth, setCoordMonth] = useState(defaultMonth);
  const name = (id: string | null) => (id ? members.find((m) => m.id === id)?.name ?? "—" : t("なし", "None"));

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError("");
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? t("保存できませんでした", "Could not save"));
      else router.refresh();
    });
  };

  const select = "rounded-md border border-gray-300 px-2 py-1.5 text-sm bg-white";

  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-xs text-gray-500 mb-1">{t("獲得者（出張10%・店舗5%）", "Acquirer (10% mobile / 5% studio)")}</p>
        {canEdit ? (
          <select className={select} disabled={pending} value={acquirerMemberId ?? ""}
            onChange={(e) => run(() => setAcquirerAction(customerId, e.target.value || null))}>
            <option value="">{t("なし", "None")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        ) : <p className="text-gray-900">{name(acquirerMemberId)}</p>}
      </div>

      <div>
        <p className="text-xs text-gray-500 mb-1">{t("お客さま担当（5%。月100本を超えた月は出張10%・店舗8%。月ごとに変えられる）", "Client manager (5%; 10% mobile / 8% studio in months over 100 sessions; can change by month)")}</p>
        {coordinators.length === 0
          ? <p className="text-gray-400">{t("まだ決まっていません", "Not set")}</p>
          : (
            <ul className="divide-y divide-gray-100">
              {coordinators.map((c) => (
                <li key={c.id} className="py-1 flex items-center justify-between gap-3">
                  <span>{t(`${c.startMonth.replace("-", "年")}月から`, `From ${c.startMonth}`)}　<b>{name(c.memberId)}</b></span>
                  {canEdit && (
                    <button type="button" className="text-xs text-gray-400 hover:text-red-600" disabled={pending}
                      onClick={() => run(() => deleteCoordinatorAction(customerId, c.id))}>{t("消す", "Delete")}</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        {canEdit && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="month" className={select} value={coordMonth} min="2026-12" onChange={(e) => setCoordMonth(e.target.value)} />
            <span className="text-gray-500">{t("から", "from")}</span>
            <select className={select} value={coordMember} onChange={(e) => setCoordMember(e.target.value)}>
              <option value="">{t("なし", "None")}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <button type="button" disabled={pending}
              className="rounded-md bg-gray-900 text-white px-3 py-1.5 text-sm disabled:opacity-50"
              onClick={() => run(() => setCoordinatorAction(customerId, coordMember || null, coordMonth))}>
              {t("この月から変える", "Set from this month")}
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
      <p className="text-xs text-gray-400">
        {canEdit
          ? t("2027年1月のレッスンから報酬に使います。12月までの報酬は変わりません。", "Used for pay from January 2027 lessons. Pay up to December does not change.")
          : t("決められるのは代表だけです。", "Only the owner can change this.")}
      </p>
    </div>
  );
}
