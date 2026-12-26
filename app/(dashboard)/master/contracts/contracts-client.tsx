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
import { type ContractFile, CONTRACT_FILE_KINDS, matchContractFile, formatSize } from "@/lib/member-contract-files-types";
import {
  saveContractAction, uploadContractFileAction, updateContractFileAction, deleteContractFileAction, openContractFileAction,
} from "./actions";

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
  files: ContractFile[];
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

export function ContractsClient({ rows, ready, filesReady, today }: { rows: ContractRow[]; ready: boolean; filesReady: boolean; today: string }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId ? rows.find((r) => r.memberId === editingId) ?? null : null;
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

      <BulkUpload rows={rows} filesReady={filesReady} />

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
                onClick={() => setEditingId(r.memberId)}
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
                  {r.files.length > 0 && (
                    <span className="text-xs text-gray-600 whitespace-nowrap">
                      PDF {r.files.length}{r.files.some((f) => f.kind === "signed") ? "（署名ずみあり）" : ""}
                    </span>
                  )}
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

      {editing && <EditDialog key={editing.memberId} row={editing} ready={ready} filesReady={filesReady} today={today} onClose={() => setEditingId(null)} />}
    </div>
  );
}

const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white";
const labelCls = "block text-xs font-bold text-gray-600 mb-1";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span>{children}</label>;
}

function EditDialog({ row, ready, filesReady, today, onClose }: { row: ContractRow; ready: boolean; filesReady: boolean; today: string; onClose: () => void }) {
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

        <ContractFiles row={row} filesReady={filesReady}
          onSigned={() => setC((p) => ({ ...p, status: "signed", signedOn: p.signedOn ?? today }))} />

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

/** 1分だけ使える URL を受け取って、別のタブで開く（iPhone で止められないよう、先にタブを開いておく） */
async function openFile(id: string, setError: (s: string) => void) {
  const w = window.open("", "_blank");
  const r = await openContractFileAction(id);
  if (!r.ok) { w?.close(); setError(r.error); return; }
  if (w) w.location.href = r.url; else window.location.assign(r.url);
}

const dateText = (iso: string) => iso.slice(0, 10).replaceAll("-", "/");

function ContractFiles({ row, filesReady, onSigned }: { row: ContractRow; filesReady: boolean; onSigned: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [kind, setKind] = useState<string>("draft");
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError("");
    start(async () => {
      const r = await fn();
      if (!r.ok) { setError(r.error ?? "できませんでした"); return; }
      router.refresh();
    });
  };
  const upload = () => {
    if (!file) { setError("PDF を選んでください"); return; }
    const fd = new FormData();
    fd.set("memberId", row.memberId); fd.set("kind", kind); fd.set("file", file);
    run(async () => {
      const r = await uploadContractFileAction(fd);
      if (r.ok) { setFile(null); setInputKey((k) => k + 1); if (kind === "signed") onSigned(); }
      return r;
    });
  };

  return (
    <div className="rounded-xl border border-gray-200 p-3 space-y-3">
      <div>
        <p className="text-sm font-bold text-gray-900">契約書の PDF</p>
        <p className="text-xs text-gray-500">鍵の付いた保管場所に入ります。見られるのは代表だけです（「本人にも見せる」にした PDF だけ、本人が自分の画面で開けます）。</p>
      </div>
      {!filesReady && <p className="text-sm text-amber-800">保管場所がまだありません（SQL の反映待ち）。</p>}

      {row.files.length === 0 ? (
        <p className="text-sm text-gray-400">まだ入っていません</p>
      ) : (
        <ul className="space-y-2">
          {row.files.map((f) => (
            <li key={f.id} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", f.kind === "signed" ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-700")}>
                  {f.kind === "signed" ? "署名ずみ" : "署名前"}
                </span>
                <span className="font-bold text-gray-900 [overflow-wrap:anywhere]">{f.fileName}</span>
                <span className="text-xs text-gray-500">{dateText(f.uploadedAt)}・{formatSize(f.sizeBytes)}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => openFile(f.id, setError)} className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-bold text-white">開く</button>
                <label className="flex items-center gap-1 text-xs text-gray-700">
                  <input type="checkbox" checked={f.sharedWithMember} disabled={pending}
                    onChange={(e) => run(() => updateContractFileAction(f.id, { shared: e.target.checked }))} />
                  本人にも見せる
                </label>
                <select className="rounded border border-gray-300 px-2 py-1 text-xs" value={f.kind} disabled={pending}
                  onChange={(e) => run(() => updateContractFileAction(f.id, { kind: e.target.value }))}>
                  {CONTRACT_FILE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
                <button type="button" disabled={pending}
                  onClick={() => { if (confirm(`「${f.fileName}」を消しますか？（元に戻せません）`)) run(() => deleteContractFileAction(f.id)); }}
                  className="text-xs text-red-600 hover:underline">消す</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
        <label className="block">
          <span className={labelCls}>種類</span>
          <select className="rounded-lg border border-gray-300 px-2 py-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
            {CONTRACT_FILE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </label>
        <label className="block min-w-0 flex-1">
          <span className={labelCls}>PDF</span>
          <input key={inputKey} type="file" accept="application/pdf,.pdf" className="block w-full text-sm"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button type="button" onClick={upload} disabled={pending || !file || !filesReady}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {pending ? "保存中…" : "入れる"}
        </button>
      </div>
      <p className="text-xs text-gray-500">「署名ずみ」を入れると、契約の状態が「締結済み」になります（締結日が空なら今日の日付）。</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** PDF をまとめて入れる（ファイル名から人を探す。見つからない分は選ぶ） */
function BulkUpload({ rows, filesReady }: { rows: ContractRow[]; filesReady: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<{ file: File; memberId: string; kind: string; state: "" | "done" | "error"; error?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const people = useMemo(() => rows.map((r) => ({ id: r.memberId, name: r.name })), [rows]);

  const pick = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    setItems(files.map((file) => ({ file, memberId: matchContractFile(file.name, people)?.id ?? "", kind: "draft", state: "" })));
  };
  const setItem = (i: number, patch: Partial<(typeof items)[number]>) =>
    setItems((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const ready = items.length > 0 && items.every((x) => x.memberId);
  const uploadAll = async () => {
    setBusy(true);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === "done") continue;
      const fd = new FormData();
      fd.set("memberId", it.memberId); fd.set("kind", it.kind); fd.set("file", it.file);
      const r = await uploadContractFileAction(fd);
      setItem(i, r.ok ? { state: "done" } : { state: "error", error: r.error });
    }
    setBusy(false);
    router.refresh();
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} disabled={!filesReady}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-800 disabled:opacity-50">
        契約書の PDF をまとめて入れる
      </button>
    );
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-gray-900">契約書の PDF をまとめて入れる</p>
        <button type="button" onClick={() => { setOpen(false); setItems([]); }} className="text-sm text-gray-500">閉じる</button>
      </div>
      <p className="text-xs text-gray-500">いくつでも選べます。ファイル名の名前から、だれの契約書かを自動で選びます（違うときは直してください）。入れた PDF は代表だけが見られます。</p>
      <input type="file" multiple accept="application/pdf,.pdf" className="block w-full text-sm" onChange={(e) => pick(e.target.files)} />
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((it, i) => (
            <li key={i} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <p className="font-bold text-gray-900 [overflow-wrap:anywhere]">{it.file.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <select className={cn("rounded border px-2 py-1 text-xs", it.memberId ? "border-gray-300" : "border-red-400 bg-red-50")}
                  value={it.memberId} disabled={busy || it.state === "done"} onChange={(e) => setItem(i, { memberId: e.target.value })}>
                  <option value="">だれの契約書か選んでください</option>
                  {people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <select className="rounded border border-gray-300 px-2 py-1 text-xs" value={it.kind} disabled={busy || it.state === "done"}
                  onChange={(e) => setItem(i, { kind: e.target.value })}>
                  {CONTRACT_FILE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
                {it.state === "done" && <span className="text-xs font-bold text-emerald-700">入れました</span>}
                {it.state === "error" && <span className="text-xs text-red-600">{it.error}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && (
        <button type="button" onClick={uploadAll} disabled={busy || !ready}
          className="rounded-lg bg-gray-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "入れています…" : `${items.filter((x) => x.state !== "done").length}つ入れる`}
        </button>
      )}
    </div>
  );
}
