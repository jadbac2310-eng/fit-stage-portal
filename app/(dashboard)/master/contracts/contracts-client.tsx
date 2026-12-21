"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { PageTitle } from "@/components/ui/page-title";
import type { MemberPrivate } from "@/lib/member-private-types";
import {
  type MemberContract, type ContractStatus,
  APPENDIX_TYPES, CONTRACT_STATUSES, NATIONALITIES, WORK_RESTRICTIONS,
  labelOf, contractAlerts, contractSortKey,
} from "@/lib/member-contracts-types";
import { saveContractAction } from "./actions";

export interface ContractRow {
  memberId: string;
  name: string;
  role?: string;
  invoiceNumber?: string;
  trainingFrom?: string;
  trainingUntil?: string;
  trainingPay?: number;
  privateInfo?: MemberPrivate;
  contract?: MemberContract;
}

const TONE: Record<string, string> = {
  gray: "bg-gray-100 text-gray-700",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-blue-100 text-blue-800",
  green: "bg-emerald-100 text-emerald-800",
};

const day = (ymd?: string) => (ymd ? ymd.replaceAll("-", "/") : "");

function StatusBadge({ status }: { status: ContractStatus }) {
  const s = CONTRACT_STATUSES.find((x) => x.value === status) ?? CONTRACT_STATUSES[0];
  return <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap", TONE[s.tone])}>{s.label}</span>;
}

function trainingText(r: ContractRow, today: string): string {
  if (r.trainingPay == null || !r.trainingFrom) return "なし";
  const ended = r.trainingUntil && r.trainingUntil < today;
  return ended ? `終了（${day(r.trainingFrom)}〜${day(r.trainingUntil)}）` : `研修中（${day(r.trainingFrom)}から）`;
}

export function ContractsClient({ rows, ready, today }: { rows: ContractRow[]; ready: boolean; today: string }) {
  const [editing, setEditing] = useState<ContractRow | null>(null);
  const sorted = useMemo(
    () => [...rows].sort((a, b) => contractSortKey(a.contract, today) - contractSortKey(b.contract, today) || a.name.localeCompare(b.name, "ja")),
    [rows, today],
  );
  const counts = useMemo(() => ({
    alert: rows.filter((r) => contractAlerts(r.contract, today).length > 0).length,
    waiting: rows.filter((r) => (r.contract?.status ?? "preparing") === "waiting_info").length,
    signed: rows.filter((r) => r.contract?.status === "signed").length,
  }), [rows, today]);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto pb-10 space-y-4">
      <PageTitle title="契約管理" sub="トレーナー・スタッフごとの業務委託契約。見られるのは代表だけです。" />

      {!ready && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          表がまだありません（SQL の反映待ち）。一覧は見られますが、保存はできません。
        </p>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        <span className={cn("rounded-full px-3 py-1 font-bold", counts.alert > 0 ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-500")}>期限が近い・要確認 {counts.alert}人</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-800">情報待ち {counts.waiting}人</span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">締結済み {counts.signed}／{rows.length}人</span>
      </div>

      <ul className="space-y-2">
        {sorted.map((r) => {
          const c = r.contract;
          const alerts = contractAlerts(c, today);
          return (
            <li key={r.memberId}>
              <button
                type="button"
                onClick={() => setEditing(r)}
                className={cn(
                  "w-full text-left rounded-xl border bg-white px-4 py-3 shadow-sm hover:shadow transition",
                  alerts.length > 0 ? "border-red-300 bg-red-50/60" : "border-gray-200",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-gray-900">{r.name}</span>
                  <StatusBadge status={c?.status ?? "preparing"} />
                  {c?.appendixType && <span className="text-xs text-gray-500">別紙：{labelOf(APPENDIX_TYPES, c.appendixType)}</span>}
                  {!c && <span className="text-xs text-gray-400">まだ入力していません</span>}
                  <span className="ml-auto text-xs text-gray-500 whitespace-nowrap">
                    {c?.signedOn ? `締結 ${day(c.signedOn)}` : c?.gmoSentOn ? `送信 ${day(c.gmoSentOn)}` : ""}
                  </span>
                </div>
                {c?.missingInfo && (
                  <p className="mt-1 text-sm text-amber-800 whitespace-pre-wrap [overflow-wrap:anywhere]">足りない情報：{c.missingInfo}</p>
                )}
                {alerts.map((a) => (
                  <p key={a.kind} className={cn("mt-1 text-sm font-bold", a.past ? "text-red-700" : "text-red-600")}>⚠ {a.text}</p>
                ))}
                <p className="mt-1 text-xs text-gray-500">
                  インボイス：{r.invoiceNumber ? "あり" : "なし"}　研修：{trainingText(r, today)}
                  {c?.nationality && `　${labelOf(NATIONALITIES, c.nationality)}`}
                  {c?.residenceExpiry && `　在留期間 ${day(c.residenceExpiry)}まで`}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      {editing && <EditDialog row={editing} ready={ready} today={today} onClose={() => setEditing(null)} />}
    </div>
  );
}

const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white";
const labelCls = "block text-xs font-bold text-gray-600 mb-1";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span>{children}</label>;
}

function EditDialog({ row, ready, today, onClose }: { row: ContractRow; ready: boolean; today: string; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [c, setC] = useState<MemberContract>(row.contract ?? { memberId: row.memberId, status: "preparing" });
  const set = <K extends keyof MemberContract>(k: K, v: MemberContract[K]) => setC((p) => ({ ...p, [k]: v }));
  const str = (v: string) => (v === "" ? undefined : v);
  const foreign = c.nationality !== "japanese";
  const p = row.privateInfo;
  const alerts = contractAlerts(c, today);

  const save = () => {
    setError("");
    start(async () => {
      const r = await saveContractAction(c);
      if (!r.ok) { setError(r.error ?? "保存できませんでした"); return; }
      router.refresh();
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full md:max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl md:rounded-2xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-base font-bold text-gray-900">{row.name} の契約</p>
          <button type="button" onClick={onClose} className="text-sm text-gray-500 hover:text-gray-900">閉じる</button>
        </div>

        {alerts.map((a) => <p key={a.kind} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">⚠ {a.text}</p>)}

        <div className="grid gap-3 md:grid-cols-2">
          <Field label="別紙の種類">
            <select className={input} value={c.appendixType ?? ""} onChange={(e) => set("appendixType", str(e.target.value) as MemberContract["appendixType"])}>
              <option value="">選んでください</option>
              {APPENDIX_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="契約の状態">
            <select className={input} value={c.status} onChange={(e) => set("status", e.target.value as ContractStatus)}>
              {CONTRACT_STATUSES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="GMOサインの送信日（入れると「送信済み」に）">
            <input type="date" className={input} value={c.gmoSentOn ?? ""} onChange={(e) => set("gmoSentOn", str(e.target.value))} />
          </Field>
          <Field label="締結日（入れると「締結済み」に）">
            <input type="date" className={input} value={c.signedOn ?? ""} onChange={(e) => set("signedOn", str(e.target.value))} />
          </Field>
        </div>

        <Field label="足りない情報（本人にも見えます）">
          <textarea rows={2} className={input} value={c.missingInfo ?? ""} onChange={(e) => set("missingInfo", e.target.value)} placeholder="例：口座、在留カードの写真" />
        </Field>
        <Field label="個別条件（本人には見えません）">
          <textarea rows={2} className={input} value={c.specialTerms ?? ""} onChange={(e) => set("specialTerms", e.target.value)} placeholder="例：〇〇様の回は1回5,400円" />
        </Field>

        <div className="rounded-xl border border-gray-200 p-3 space-y-3">
          <Field label="国籍区分">
            <select className={input} value={c.nationality ?? ""} onChange={(e) => set("nationality", str(e.target.value) as MemberContract["nationality"])}>
              <option value="">選んでください</option>
              {NATIONALITIES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          {foreign && (
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="在留資格">
                <input className={input} value={c.residenceStatus ?? ""} onChange={(e) => set("residenceStatus", e.target.value)} placeholder="例：永住者、日本人の配偶者等" />
              </Field>
              <Field label="在留期間の満了日">
                <input type="date" className={input} value={c.residenceExpiry ?? ""} onChange={(e) => set("residenceExpiry", str(e.target.value))} />
              </Field>
              <Field label="就労の制限（在留カードの表記）">
                <select className={input} value={c.workRestriction ?? ""} onChange={(e) => set("workRestriction", str(e.target.value) as MemberContract["workRestriction"])}>
                  <option value="">選んでください</option>
                  {WORK_RESTRICTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="在留カードを確認した日">
                <input type="date" className={input} value={c.cardCheckedOn ?? ""} onChange={(e) => set("cardCheckedOn", str(e.target.value))} />
              </Field>
              <Field label="資格外活動許可">
                <select className={input} value={c.outsidePermission == null ? "" : c.outsidePermission ? "yes" : "no"}
                  onChange={(e) => set("outsidePermission", e.target.value === "" ? undefined : e.target.value === "yes")}>
                  <option value="">選んでください</option>
                  <option value="yes">あり</option>
                  <option value="no">なし</option>
                </select>
              </Field>
              {c.outsidePermission && (
                <Field label="資格外活動許可の期限">
                  <input type="date" className={input} value={c.outsidePermissionExpiry ?? ""} onChange={(e) => set("outsidePermissionExpiry", str(e.target.value))} />
                </Field>
              )}
            </div>
          )}
        </div>

        <Field label="メモ（本人には見えません）">
          <textarea rows={3} className={input} value={c.memo ?? ""} onChange={(e) => set("memo", e.target.value)} />
        </Field>

        <div className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700 space-y-1">
          <p className="text-xs font-bold text-gray-500">担当者マスタの情報（直すのは「トレーナー・スタッフ」の画面）</p>
          <p>インボイス：{row.invoiceNumber ? `あり（${row.invoiceNumber}）` : "なし"}</p>
          <p>研修：{trainingText(row, today)}{row.trainingPay != null && row.trainingFrom ? `・1回 ${row.trainingPay.toLocaleString("ja-JP")}円` : ""}</p>
          <p>住所：{p?.address ? `${p.postalCode ? `〒${p.postalCode} ` : ""}${p.address}` : "未入力"}</p>
          <p>電話：{p?.phone ?? "未入力"}</p>
          <p>口座：{p?.bankName ? `${p.bankName} ${p.bankBranch ?? ""} ${p.bankAccountType ?? ""} ${p.bankAccountNumber ?? ""} ${p.bankAccountHolder ?? ""}` : "未入力"}</p>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">やめる</button>
          <button type="button" onClick={save} disabled={pending || !ready}
            className="rounded-lg bg-gray-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
            {pending ? "保存中…" : "保存する"}
          </button>
        </div>
      </div>
    </div>
  );
}
