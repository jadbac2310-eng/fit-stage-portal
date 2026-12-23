import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getCustomer } from "@/lib/customers";
import { STATUS_LABEL } from "@/lib/customers-types";
import { getTrialLessons } from "@/lib/trial-lessons";
import { STATUS_LABEL as TRIAL_STATUS_LABEL } from "@/lib/trial-lessons-types";
import { getCustomerLessonHistory } from "@/lib/lessons";
import { LESSON_STATUS_LABEL } from "@/lib/lessons-types";
import { getConsentRecords } from "@/lib/consent-records";
import { getMembershipApplications } from "@/lib/membership-applications";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getCurrentIsAdmin, getCurrentMember, getMembersForViewer } from "@/lib/members";
import { getCustomerRoles, currentJstMonth } from "@/lib/commission-roles-data";
import { RolesEditor } from "./roles-editor";
import { buildIntakeEntries } from "@/lib/intake";
import { getLang } from "@/lib/i18n-server";
import { makeT, courseLabel, LESSON_STATUS_EN } from "@/lib/i18n";
import { PageTitle } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import { IntakeList } from "@/components/intake/intake-list";

export const dynamic = "force-dynamic";

/**
 * お客様ごとのまとめ（2026-12-09 尚樹「お客様記入したところわかりやすくまとめたい」）。
 * 顧客の一覧で名前を押すと開く。連絡先／その人が書いたもの（体験予約・同意・入会申込）／回数券／体験・レッスンの記録 を1枚に。
 * 書いたものの組み立ては「お客様の記入」（/intake）と同じ lib/intake.ts。直すのは今までどおり顧客の一覧の「編集」。
 * お金（単価・回数券の金額）は管理者にだけ出す。
 */
export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await getCustomer(id);
  if (!customer) notFound();

  const [trialsAll, consents, applications, lessons, passes, members, isAdmin, lang, me, roles] = await Promise.all([
    getTrialLessons(),
    getConsentRecords(),
    getMembershipApplications().catch(() => []),
    getCustomerLessonHistory(id, "2100-01-01T00:00:00Z", 200),
    getAllSessionPasses().catch(() => []),
    getMembersForViewer(),
    getCurrentIsAdmin(),
    getLang(),
    getCurrentMember(),
    getCustomerRoles(id),
  ]);
  const t = makeT(lang);
  const trials = trialsAll.filter((x) => x.customerId === id || x.pairCustomerId === id);
  const entries = buildIntakeEntries({
    trials: trials.filter((x) => x.customerId === id),
    consents: consents.records.filter((c) => c.customerId === id),
    applications: applications.filter((a) => a.customerId === id),
  }, lang);
  const myPasses = passes.filter((p) => p.customerId === id).sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
  const salesName = members.find((m) => m.id === customer.salesMemberId)?.name;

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
    [t("状況", "Status"), lang === "en" ? ({ active: "Active", inactive: "Left", pending: "Under review", trial: "Trial", lost: "Trial only" } as Record<string, string>)[customer.status] : STATUS_LABEL[customer.status]],
    [t("電話", "Phone"), customer.phoneNumber],
    [t("メール", "Email"), customer.email],
    [t("住所", "Address"), customer.address],
    [t("生年月日", "Date of birth"), customer.dateOfBirth ? day(customer.dateOfBirth) : undefined],
    [t("担当営業", "Sales"), salesName],
    [t("レッスンの基本の長さ", "Usual length"), customer.lessonMinutes ? t(`${customer.lessonMinutes}分`, `${customer.lessonMinutes} min`) : undefined],
    [t("登録日", "Added"), day(customer.createdAt)],
    [t("メモ", "Notes"), customer.note],
  ];

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10 space-y-4">
      <Link href="/master/customers" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">
        <ChevronLeft size={14} /> {t("顧客の一覧へ（編集はこちら）", "Back to customers (edit there)")}
      </Link>
      <PageTitle title={customer.fullName} sub={t("このお客様のまとめ", "Customer summary")} />

      <SectionBox title={t("連絡先・基本", "Contact & basics")} padded>
        <dl className="divide-y divide-gray-100 text-sm">
          {profile.filter(([, v]) => v && v.trim()).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5">
              <dt className="text-xs text-gray-500 pt-0.5">{k}</dt>
              <dd className="text-gray-900 whitespace-pre-wrap [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ))}
        </dl>
      </SectionBox>

      <SectionBox title={t(`お客様が書いたもの（${entries.length}件）`, `What the customer sent (${entries.length})`)} padded>
        {entries.length === 0
          ? <p className="text-sm text-gray-400">{t("HPのフォーム・同意ボタンから届いたものはありません（手で登録したお客様）。", "Nothing sent from the website forms (added by hand).")}</p>
          : <IntakeList entries={entries} withFilters={false} withName={false} openFirst />}
      </SectionBox>

      {myPasses.length > 0 && (
        <SectionBox title={t("回数券", "Session passes")} padded>
          <ul className="divide-y divide-gray-100 text-sm">
            {myPasses.map((p) => (
              <li key={p.id} className="py-1.5 flex items-baseline justify-between gap-3">
                <span className="text-gray-900">
                  {day(p.purchasedAt)}　{t(`${p.totalCount}回券`, `${p.totalCount}-session pass`)}{p.personCount > 1 ? t(`（${p.personCount}名）`, ` (${p.personCount} people)`) : ""}
                  {isAdmin && p.price != null && <span className="text-gray-500 text-xs">　¥{p.price.toLocaleString("ja-JP")}</span>}
                </span>
                <span className={p.remainingCount > 0 ? "text-sm font-bold text-blue-700 tabular-nums" : "text-xs text-gray-400"}>
                  {t(`残り ${p.remainingCount}回`, `${p.remainingCount} left`)}
                </span>
              </li>
            ))}
          </ul>
        </SectionBox>
      )}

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

      <SectionBox title={t(`体験・レッスン（${history.length}回）`, `Trials & sessions (${history.length})`)} padded>
        {history.length === 0
          ? <p className="text-sm text-gray-400">{t("まだありません。", "None yet.")}</p>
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
    </div>
  );
}
