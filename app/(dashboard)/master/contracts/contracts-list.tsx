import { cn } from "@/lib/cn";
import { PageTitle } from "@/components/ui/page-title";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { CONTRACT_STATUSES, type ContractListRow } from "@/lib/member-contracts-types";

const TONE: Record<string, string> = {
  gray: "bg-gray-100 text-gray-700",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-blue-100 text-blue-800",
  green: "bg-emerald-100 text-emerald-800",
};
const day = (ymd?: string) => (ymd ? ymd.replaceAll("-", "/") : "");

/** 契約管理の一覧（サム・野口。見るだけ。2027-01-02）。渡ってくるのは ContractListRow の項目だけ */
export async function ContractsList({ rows }: { rows: ContractListRow[] }) {
  const lang = await getLang();
  const t = makeT(lang);
  const n = (f: (r: ContractListRow) => boolean) => rows.filter(f).length;
  const alert = n((r) => r.alerts.length > 0);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto pb-10 space-y-4">
      <PageTitle
        title={t("契約管理", "Contracts")}
        sub={t("契約の状態と、足りない情報の一覧です（見るだけ）。直すのは尚樹さんです。", "Contract status and missing information (view only). Naoki makes changes.")}
      />
      <div className="flex flex-wrap gap-2 text-sm">
        <span className={cn("rounded-full px-3 py-1 font-bold", alert > 0 ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-500")}>{t(`期限が近い・要確認 ${alert}人`, `Needs attention: ${alert}`)}</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-800">{t(`情報待ち ${n((r) => r.status === "waiting_info")}人`, `Waiting for info: ${n((r) => r.status === "waiting_info")}`)}</span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">{t(`締結済み ${n((r) => r.status === "signed")}／${rows.length}人`, `Signed: ${n((r) => r.status === "signed")} of ${rows.length}`)}</span>
      </div>
      <ul className="bg-white border border-[var(--portal-line)] divide-y divide-[var(--portal-line)]">
        {rows.map((r) => {
          const s = CONTRACT_STATUSES.find((x) => x.value === r.status) ?? CONTRACT_STATUSES[0];
          return (
            <li key={r.id} className={cn("px-3.5 py-3", r.alerts.length > 0 && "bg-red-50/60")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-gray-900">{r.name}</span>
                <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap", TONE[s.tone])}>{lang === "en" ? s.en : s.label}</span>
                <span className="ml-auto text-xs text-gray-500 whitespace-nowrap">
                  {r.signedOn ? t(`締結 ${day(r.signedOn)}`, `Signed ${day(r.signedOn)}`) : r.sentOn ? t(`送信 ${day(r.sentOn)}`, `Sent ${day(r.sentOn)}`) : ""}
                </span>
              </div>
              {r.missingInfo && <p className="mt-1 text-xs text-amber-800 whitespace-pre-wrap [overflow-wrap:anywhere]">{t("足りない情報：", "Missing: ")}{r.missingInfo}</p>}
              {r.alerts.map((a) => <p key={a.kind} className={cn("mt-1 text-xs font-bold", a.past ? "text-red-700" : "text-red-600")}>⚠ {lang === "en" ? a.en : a.text}</p>)}
              {r.residenceExpiry && <p className="mt-1 text-xs text-gray-500">{t(`在留期間 ${day(r.residenceExpiry)} まで`, `Period of stay until ${day(r.residenceExpiry)}`)}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
