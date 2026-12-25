import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Phone, Mail, Plus } from "lucide-react";
import { getCustomer, getCustomers } from "@/lib/customers";
import { CUSTOMER_TYPE_LABEL, isFctCustomer, type Customer } from "@/lib/customers-types";
import { getTrialLessons } from "@/lib/trial-lessons";
import { STATUS_LABEL as TRIAL_STATUS_LABEL } from "@/lib/trial-lessons-types";
import { getCustomerLessonHistory, getLessons } from "@/lib/lessons";
import { LESSON_STATUS_LABEL } from "@/lib/lessons-types";
import { getConsentRecords } from "@/lib/consent-records";
import { getMembershipApplications } from "@/lib/membership-applications";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getAllPlans, getAllSessionPassPrices, planUnitPrice, buildSessionPassPriceMap, buildLessonFeeMap } from "@/lib/plans-master";
import { getPayments, buildReceivables, type Receivable } from "@/lib/payments";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { recentReadStart } from "@/lib/recent-months";
import { getCurrentMember, getMembersForViewer } from "@/lib/members";
import { canReception } from "@/lib/pipeline-access";
import { canIssueReceipt } from "@/lib/receipt-access";
import { customersForStaff, passesForStaff } from "@/lib/staff-view";
import { getFctStores } from "@/lib/fct-stores";
import { getCustomerRoles, currentJstMonth } from "@/lib/commission-roles-data";
import { RolesEditor } from "./roles-editor";
import { InfoSection, PassesSection, PaymentsSection } from "./customer-sections";
import { StatusSelect, StatusBadge } from "../customers-client";
import { buildIntakeEntries } from "@/lib/intake";
import { getLang } from "@/lib/i18n-server";
import { makeT, courseLabel, LESSON_STATUS_EN } from "@/lib/i18n";
import { SectionBox } from "@/components/ui/section-box";
import { IntakeList } from "@/components/intake/intake-list";

export const dynamic = "force-dynamic";

/** "2026-12" から months か月ぶんの月（新しい順） */
function lastMonths(fromMonth: string, months: number): string[] {
  const [y, m] = fromMonth.split("-").map((x) => parseInt(x, 10));
  const out: string[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/**
 * このお客さまの直近12か月の売上（入金管理と同じ buildReceivables）。
 * 請求をこのお客さまにまとめている人（法人の社員など）のぶんも入れる。入金管理を開ける人だけが読む。
 */
async function loadReceivables(customerId: string, customers: Customer[]): Promise<Receivable[]> {
  const [passes, plans, lessons, trials, plansMaster, sppPrices, payments] = await Promise.all([
    getAllSessionPasses(), getAllCustomerPlans(), getLessons(recentReadStart()), getTrialLessons(),
    getAllPlans(), getAllSessionPassPrices(), getPayments(),
  ]);
  const scope = new Set([customerId, ...customers.filter((c) => c.billingToCustomerId === customerId).map((c) => c.id)]);
  const singleMaster = plansMaster.find((p) => p.paymentType === "single");
  // 段階単価は、まとめた人数の合計で決まるので全員のレッスンで数える（入金管理と同じ）
  const tieredPrices = tieredLessonPricesAll({ customers, lessons });
  const data = {
    customers,
    passes: passes.filter((p) => scope.has(p.customerId)),
    plans: plans.filter((p) => scope.has(p.customerId)),
    lessons: lessons.filter((l) => scope.has(l.customerId)),
    trialLessons: trials.filter((t) => scope.has(t.customerId)),
    payments,
    singleSessionFee: singleMaster ? planUnitPrice(singleMaster) : 0,
    sessionPassPriceMap: buildSessionPassPriceMap(sppPrices),
    lessonFees: buildLessonFeeMap(plansMaster),
    tieredPrices,
  };
  // 締日のあるお客さまは、21日以降の分が「来月分」になるので、来月分から数える（2026-12-25）
  const [cy, cm] = currentJstMonth().split("-").map((x) => parseInt(x, 10));
  const next = new Date(Date.UTC(cy, cm, 1));
  const nextMonth = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
  const all = lastMonths(nextMonth, 13).flatMap((month) => buildReceivables(month, data));
  // 新しい順（画面で未入金と入金済みに分ける）
  return all.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * お客様ごとのまとめ（2026-12-09）→ その場で操作できる画面に（2026-12-23 尚樹
 * 「顧客の情報を開いたら、入金・回数券・個人情報、お客さんのページ開いたら全部そこで一括管理できるように」）。
 * 顧客の一覧で名前を押すと開く。基本情報（直せる）／回数券（足す・直す）／入金（記録・領収書）／体験・レッスン（追加へ）／お客様が書いたもの。
 * 全員分の一覧（顧客・回数券・入金管理・請求書）は今までどおり。
 * お金（お客さまごとの金額・回数券の金額・入金）は、管理者でない人にはページに入れない（lib/staff-view.ts）。入金は入金管理を開ける人だけ。
 */
export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await getCustomer(id);
  if (!customer) notFound();

  const [trialsAll, consents, applications, lessons, passes, members, lang, me, roles, sppPrices] = await Promise.all([
    getTrialLessons(),
    getConsentRecords(),
    getMembershipApplications().catch(() => []),
    getCustomerLessonHistory(id, "2100-01-01T00:00:00Z", 200),
    getAllSessionPasses().catch(() => []),
    getMembersForViewer(),
    getLang(),
    getCurrentMember(),
    getCustomerRoles(id),
    getAllSessionPassPrices().catch(() => []),
  ]);
  const isAdmin = !!me?.isAdmin;
  const canEditInfo = canReception(me);
  const canSeePayments = canIssueReceipt(me);
  const t = makeT(lang);

  // 管理者は請求のまとめ先を選ぶのに全員の一覧がいる。入金の計算にも使う
  const allCustomers = isAdmin || canSeePayments ? await getCustomers() : [];
  const [fctStores, receivables] = await Promise.all([
    isAdmin ? getFctStores() : Promise.resolve([]),
    canSeePayments ? loadReceivables(id, allCustomers) : Promise.resolve([] as Receivable[]),
  ]);
  const fctRates = Array.from(new Set(fctStores.map((f) => f.rate))).sort((a, b) => a - b);

  const trials = trialsAll.filter((x) => x.customerId === id || x.pairCustomerId === id);
  const entries = buildIntakeEntries({
    trials: trials.filter((x) => x.customerId === id),
    consents: consents.records.filter((c) => c.customerId === id),
    applications: applications.filter((a) => a.customerId === id),
  }, lang);
  const myPassesAll = passes.filter((p) => p.customerId === id).sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
  const myPasses = isAdmin ? myPassesAll : passesForStaff(myPassesAll);
  const passLeft = myPassesAll.reduce((s, p) => s + Math.max(0, p.remainingCount), 0);
  const memberNames = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const salesName = isFctCustomer(customer) ? "FCT" : members.find((m) => m.id === customer.salesMemberId)?.name;
  // 画面（ブラウザ）に渡すお客さま。管理者でない人には、お客さまごとの金額・請求の決まりを抜く
  const customerForForm = isAdmin ? customer : customersForStaff([customer])[0];

  // 体験とレッスンを1本に（新しい順）
  const history = [
    ...trials.map((x) => ({
      key: `t-${x.id}`, href: `/schedule/${x.id}`, at: x.scheduledAt, kind: t("体験", "Trial"),
      trainer: x.trainerMemberName, status: lang === "en" ? x.status : TRIAL_STATUS_LABEL[x.status],
      course: x.contracted === true ? t("契約成功", "Signed up") : x.contracted === false ? t("見送り", "Not signed") : "",
      note: (x.pairCustomerId === id ? x.pairHandoverNote : x.handoverNote) ?? "",
    })),
    ...lessons.map((l) => ({
      key: `l-${l.id}`, href: `/schedule/${l.id}`, at: l.scheduledAt, kind: t("レッスン", "Session"),
      trainer: l.trainerMemberName, status: lang === "en" ? LESSON_STATUS_EN[l.status] ?? l.status : LESSON_STATUS_LABEL[l.status],
      course: courseLabel(l.course, lang), note: l.note ?? "",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === "en" ? "en-US" : "ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit",
  });
  const day = (ymd: string) => ymd ? ymd.slice(0, 10).replaceAll("-", "/") : "";

  const profile: [string, string | undefined][] = [
    [t("区分", "Type"), lang === "en" ? (customer.customerType === "corporate" ? "Company" : "Individual") : CUSTOMER_TYPE_LABEL[customer.customerType]],
    [t("電話", "Phone"), customer.phoneNumber],
    [t("メール", "Email"), customer.email],
    [t("住所", "Address"), customer.address],
    [t("生年月日", "Date of birth"), customer.dateOfBirth ? day(customer.dateOfBirth) : undefined],
    [t("担当営業", "Sales"), salesName],
    [t("開始希望日", "Preferred start"), customer.desiredStartDate ? day(customer.desiredStartDate) : undefined],
    [t("レッスンの基本の長さ", "Usual length"), customer.lessonMinutes ? t(`${customer.lessonMinutes}分`, `${customer.lessonMinutes} min`) : undefined],
    [t("英語のお客さま", "English-speaking client"), customer.englishPriceFrom ? t(`はい（${day(customer.englishPriceFrom)} から）`, `Yes (from ${day(customer.englishPriceFrom)})`) : undefined],
    ...(isAdmin
      ? [[t("都度の単価", "Single-session price"), customer.singleSessionPrice != null ? `¥${customer.singleSessionPrice.toLocaleString("ja-JP")}` : undefined] as [string, string | undefined]]
      : []),
    [t("登録日", "Added"), day(customer.createdAt)],
    [t("メモ", "Notes"), customer.note],
  ];
  const rows = profile.filter((r): r is [string, string] => !!r[1] && r[1].trim() !== "");

  const jumps: [string, string][] = [
    ["info", t("基本情報", "Details")],
    ["passes", t("回数券", "Passes")],
    ...(canSeePayments ? [["payments", t("入金", "Payments")] as [string, string]] : []),
    ["history", t("体験・レッスン", "Sessions")],
    ["intake", t("記入", "Forms")],
  ];
  const box = "scroll-mt-20";
  const unpaidCount = receivables.filter((r) => !r.payment).length;

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10 space-y-4">
      <Link href="/master/customers" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">
        <ChevronLeft size={14} /> {t("顧客の一覧へ", "Back to clients")}
      </Link>

      {/* 上：名前・状況・すぐ使う連絡先 */}
      <header className="bg-white border border-[var(--portal-line)] p-3 space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-lg font-bold text-gray-900 [overflow-wrap:anywhere]">{customer.fullName}</h1>
          {canEditInfo ? <StatusSelect customerId={customer.id} status={customer.status} /> : <StatusBadge status={customer.status} />}
          {isFctCustomer(customer) && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">FCT</span>}
        </div>
        {(customer.phoneNumber || customer.email) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {customer.phoneNumber && (
              <a href={`tel:${customer.phoneNumber.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-blue-700 underline underline-offset-2">
                <Phone size={13} /> {customer.phoneNumber}
              </a>
            )}
            {customer.email && (
              <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1 text-blue-700 underline underline-offset-2 [overflow-wrap:anywhere]">
                <Mail size={13} /> {customer.email}
              </a>
            )}
          </div>
        )}
        <p className="text-xs text-gray-500">
          {salesName && t(`担当営業 ${salesName}　`, `Sales: ${salesName}  `)}
          {t(`回数券 残り${passLeft}回`, `Pass: ${passLeft} left`)}
          {canSeePayments && unpaidCount > 0 && <span className="text-amber-700 font-semibold">{t(`　未入金 ${unpaidCount}件`, `  Unpaid: ${unpaidCount}`)}</span>}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={`/lessons/regular?customer=${id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 px-3 py-2 rounded-lg">
            <Plus size={13} /> {t("レッスンを追加", "Add lesson")}
          </Link>
          <Link href={`/lessons/trial?customer=${id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-lg">
            <Plus size={13} /> {t("体験を追加", "Add trial")}
          </Link>
        </div>
      </header>

      {/* ページの中の移動 */}
      <nav aria-label={t("このページの中", "On this page")} className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1">
        {jumps.map(([anchor, label]) => (
          <a key={anchor} href={`#${anchor}`}
            className="flex-shrink-0 text-xs font-medium text-gray-700 bg-white border border-gray-200 hover:border-gray-400 px-3 py-1.5 rounded-full">
            {label}
          </a>
        ))}
      </nav>

      <SectionBox id="info" className={box} title={t("基本情報", "Details")} padded>
        <InfoSection
          customer={customerForForm} rows={rows} canEdit={canEditInfo} isAdmin={isAdmin}
          members={members.map((m) => ({ id: m.id, name: m.name, role: m.role }))}
          fctRates={isAdmin ? fctRates : []} allCustomers={isAdmin ? allCustomers : []}
        />
      </SectionBox>

      <SectionBox id="passes" className={box} title={t("回数券", "Session passes")} action={{ label: t("全員の回数券", "All passes"), href: "/plans" }} padded>
        <PassesSection
          customerId={id} passes={myPasses} isAdmin={isAdmin} canAddPass={canSeePayments}
          sessionPassPriceMap={buildSessionPassPriceMap(sppPrices)} memberNames={memberNames}
        />
      </SectionBox>

      {canSeePayments && (
        <SectionBox id="payments" className={box} title={t("入金", "Payments")} action={{ label: t("全員の入金", "All payments"), href: "/admin/payments" }} padded>
          <PaymentsSection receivables={receivables} canEdit={isAdmin} />
        </SectionBox>
      )}

      <SectionBox id="history" className={box} title={t(`体験・レッスン（${history.length}回）`, `Trials & sessions (${history.length})`)} padded>
        {history.length === 0
          ? <p className="text-sm text-gray-400">{t("まだありません。上の「レッスンを追加」「体験を追加」から入れられます。", "None yet. Use “Add lesson” or “Add trial” above.")}</p>
          : (
            <ul className="divide-y divide-gray-100">
              {history.map((h) => (
                <li key={h.key} className="py-2">
                  <Link href={h.href} className="block hover:bg-gray-50 -mx-1 px-1 rounded">
                    <span className="flex items-center gap-2 flex-wrap text-sm">
                      <span className="text-gray-900 tabular-nums">{fmt(h.at)}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">{h.kind}</span>
                      {h.course && <span className="text-xs text-gray-500">{h.course}</span>}
                      <span className="text-xs text-gray-500">{h.status}</span>
                      {h.trainer && <span className="text-xs text-gray-600 ml-auto">{h.trainer}</span>}
                    </span>
                    {h.note.trim() && (
                      <span className="block mt-1 text-xs text-gray-700 whitespace-pre-wrap line-clamp-3 [overflow-wrap:anywhere]">{h.note.trim()}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </SectionBox>

      <SectionBox id="intake" className={box} title={t(`お客様が書いたもの（${entries.length}件）`, `What the customer sent (${entries.length})`)} padded>
        {entries.length === 0
          ? <p className="text-sm text-gray-400">{t("HPのフォーム・同意ボタンから届いたものはありません（手で登録したお客様）。", "Nothing sent from the website forms (added by hand).")}</p>
          : <IntakeList entries={entries} withFilters={false} withName={false} openFirst />}
      </SectionBox>

      {isAdmin && (
        <SectionBox title={t("報酬の役割（2027年1月から）", "Pay roles (from January 2027)")} padded>
          {roles.ready ? (
            <RolesEditor
              customerId={id}
              members={members.map((m) => ({ id: m.id, name: m.name }))}
              acquirerMemberId={roles.acquirerMemberId}
              coordinators={roles.coordinators}
              canEdit={me?.isOwner === true}
              defaultMonth={currentJstMonth() < "2027-01" ? "2027-01" : currentJstMonth()}
              en={lang === "en"}
            />
          ) : <p className="text-sm text-gray-400">{t("表がまだありません（SQL の反映待ち）。", "Not ready yet (database update pending).")}</p>}
        </SectionBox>
      )}
    </div>
  );
}
