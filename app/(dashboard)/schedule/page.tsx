import { customersForStaff, hourlyTasksForStaff, lessonsForStaff, passesForStaff, venuesForStaff } from "@/lib/staff-view";
import { getCurrentMember, getMembersForViewer } from "@/lib/members";
import { getLessons, getPassLessonStubs } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getCustomers } from "@/lib/customers";
import { getAllSessionPasses } from "@/lib/session-passes";
import { passUsageOrdinals, PASS_UNPAID_FROM } from "@/lib/session-passes-types";
import { getPaidSourceIds } from "@/lib/payments";
import { isPassPendingLesson } from "@/lib/lessons-types";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getRentalGyms } from "@/lib/rental-gyms";
import { getStores } from "@/lib/stores";
import { getFctStores } from "@/lib/fct-stores";
import { getAvenirStores } from "@/lib/avenir-stores";
import { getCustomerVenueFees } from "@/lib/customer-venue-fees";
import { getPersonalEventsInRange } from "@/lib/personal-events";
import { getHourlyTasks } from "@/lib/hourly-tasks";
import { ScheduleClient, type ScheduleItem } from "./schedule-client";
import { getT } from "@/lib/i18n-server";
import type { HandoverTrial } from "./handover";

/**
 * どこから読むか（日本時間の YYYY-MM-01）。既定は2か月前の1日から（先の予定は全部）。
 * 前は全期間を毎回読んで端末へ送っていて、記録が増えるほど遅くなっていた（2026-11-16）。
 * もっと前を見たいときは ?since=YYYY-MM で広げる（画面の「さらに前を読み込む」）。
 */
const DEFAULT_MONTHS_BACK = 2;
function resolveSince(param?: string): string {
  if (param && /^\d{4}-\d{2}$/.test(param)) return `${param}-01`;
  const jst = new Date(Date.now() + 9 * 3600 * 1000);
  const d = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() - DEFAULT_MONTHS_BACK, 1));
  return d.toISOString().slice(0, 10);
}

export const dynamic = "force-dynamic";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string; since?: string }>;
}) {
  // ダッシュボードの「今日は◯レッスン」から、全員ぶんを開いて内訳を見られるようにする
  const { member: memberParam, since: sinceParam } = await searchParams;
  const since = resolveSince(sinceParam);
  const member = await getCurrentMember();

  if (!member) {
    const t = await getT();
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 px-6 text-center">
        <p className="text-4xl">🗓️</p>
        <p className="text-sm font-semibold text-gray-600">{t("担当者アカウントに紐づいていません", "Your account isn't linked to a staff profile")}</p>
        <p className="text-xs text-gray-400">{t("管理者に担当者の割り当てを依頼してください", "Ask an admin to link it")}</p>
      </div>
    );
  }

  const isAdmin = member.isAdmin;
  // 全員が全員のスケジュールを閲覧できる（編集は管理者のみ）。担当者フィルタ用に全員分を取得。
  // customers / sessionPasses / customerPlans はスケジュールから通常レッスンを追加するフォーム用。
  const [lessons, trialLessons, members, personalEvents, hourlyTasks, customers, sessionPasses, customerPlans, rentalGyms, stores, fctStores, avenirStores, venueFees] = await Promise.all([
    getLessons(since),
    getTrialLessons(),          // 体験は件数が少なく、引き継ぎ（最初の困りごと）に古い回も要るので全部読む
    getMembersForViewer(),
    getPersonalEventsInRange(`${since}T00:00:00+09:00`),
    getHourlyTasks(since),
    getCustomers(),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getRentalGyms(),
    getStores(),
    getFctStores(),
    getAvenirStores(),
    getCustomerVenueFees(),
  ]);

  const items: ScheduleItem[] = [];
  const memberById = new Map(members.map((m) => [m.id, m]));
  const nameOf = (id?: string) => (id ? memberById.get(id)?.name : undefined);
  const avatarOf = (id?: string) => (id ? memberById.get(id)?.avatarUrl : undefined);
  const sinceMs = new Date(`${since}T00:00:00+09:00`).getTime();

  // 回数券レッスンが「何回目の利用か」を事前計算（回数券ごとに紐づくレッスンを日時順に数える）。
  // 読み込んだ期間より前の回も数えに入れるため、画面に出る回数券の分だけ、全期間の回を軽い列で読み直す。
  const passStubs = await getPassLessonStubs(lessons.map((l) => l.sessionPassId ?? ""));
  const lessonsByPass = new Map<string, { id: string; scheduledAt: string; createdAt: string; status?: string }[]>();
  for (const l of passStubs) {
    const arr = lessonsByPass.get(l.sessionPassId);
    if (arr) arr.push(l);
    else lessonsByPass.set(l.sessionPassId, [l]);
  }
  const passTotalById = new Map(sessionPasses.map((p) => [p.id, p.totalCount]));
  // 回数券の未払い（2026-11-22 尚樹「未払いの回数券でレッスンするとき、スケジュールで分かるように」）。
  // 入金管理に入金の記録が無い回数券。PASS_UNPAID_FROM より後に追加した券だけを見る
  const usedPassIds = new Set(lessons.map((l) => l.sessionPassId).filter((x): x is string => !!x));
  const unpaidCandidates = sessionPasses
    .filter((p) => usedPassIds.has(p.id) && p.createdAt >= PASS_UNPAID_FROM)
    .map((p) => p.id);
  const paidPassIds = await getPaidSourceIds("session_pass", unpaidCandidates);
  const unpaidPassIds = new Set(unpaidCandidates.filter((id) => !paidPassIds.has(id)));
  const passUsageByLessonId = new Map<string, { ordinal: number; total?: number }>();
  for (const [passId, passLessons] of lessonsByPass) {
    const ordinals = passUsageOrdinals(passLessons);
    for (const l of passLessons) {
      // キャンセルした回は消費しないので序数が付かない。印を付けずに飛ばす
      const ordinal = ordinals.get(l.id);
      if (ordinal == null) continue;
      passUsageByLessonId.set(l.id, { ordinal, total: passTotalById.get(passId) });
    }
  }

  // 顧客の担当営業。通常レッスンにも付けておくと、
  // 営業担当の表示と「◯◯さんのスケジュール」（営業別カレンダー）の両方で使える。
  const salesOf = new Map(customers.map((c) => [c.id, c.salesMemberId]));
  const customerNameOf = new Map(customers.map((c) => [c.id, c.fullName]));

  // 通常レッスン（読み込んだ期間のぶん）
  for (const l of lessons) {
    const salesId = salesOf.get(l.customerId);
    items.push({
      id: l.id,
      type: "regular",
      customerName: l.customerName,
      customerId: l.customerId,
      scheduledAt: l.scheduledAt,
      endAt: l.endAt,
      location: l.location,
      course: l.course,
      passOrdinal: passUsageByLessonId.get(l.id)?.ordinal,
      passPending: isPassPendingLesson(l) || undefined,
      passUnpaid: (!!l.sessionPassId && unpaidPassIds.has(l.sessionPassId)) || undefined,
      passTotal: passUsageByLessonId.get(l.id)?.total,
      status: l.status,
      trainerId: l.trainerMemberId,
      trainerName: l.trainerMemberName,
      trainerAvatarUrl: avatarOf(l.trainerMemberId),
      salesId,
      salesName: nameOf(salesId),
      salesAvatarUrl: avatarOf(salesId),
      storeId: l.storeId,
      createdById: l.createdById,
      createdByName: l.createdByName ?? nameOf(l.createdById),
      createdAt: l.createdAt,
      updatedByName: nameOf(l.updatedById),
      updatedAt: l.updatedAt,
      note: l.note,
    });
  }

  // 体験レッスン（読み込んだ期間のぶん）。引き継ぎ用に、お客さまごとの最初の体験は全期間から作る。
  const firstTrials: Record<string, HandoverTrial> = {};
  for (const t of [...trialLessons].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))) {
    if ((t.note || t.handoverNote) && !firstTrials[t.customerId]) {
      firstTrials[t.customerId] = { id: t.id, note: t.note, handoverNote: t.handoverNote, trainerName: t.trainerMemberName, scheduledAt: t.scheduledAt };
    }
    // 2名で受けた体験の2人目には、2人目の引き継ぎを出す（申込内容は2人で同じものを見せる。2026-11-23〜）
    if (t.pairCustomerId && (t.note || t.pairHandoverNote) && !firstTrials[t.pairCustomerId]) {
      firstTrials[t.pairCustomerId] = { id: t.id, note: t.note, handoverNote: t.pairHandoverNote, trainerName: t.trainerMemberName, scheduledAt: t.scheduledAt };
    }
  }
  const shownCustomers = new Set(lessons.map((l) => l.customerId));
  for (const id of Object.keys(firstTrials)) if (!shownCustomers.has(id)) delete firstTrials[id];

  for (const t of trialLessons) {
    if (new Date(t.scheduledAt).getTime() < sinceMs) continue;
    items.push({
      id: t.id,
      type: "trial",
      customerName: t.customerName,
      customerId: t.customerId,
      scheduledAt: t.scheduledAt,
      // 体験には終了時刻の列が無い。体験は60分なので、開始の1時間後を終わりとして出す
      // （2026-11-19 尚樹。通常レッスンは「10:00〜11:00」と出るのに、体験は「10:00」だけだった）
      endAt: new Date(new Date(t.scheduledAt).getTime() + 60 * 60 * 1000).toISOString(),
      location: t.location,
      status: t.status,
      trainerId: t.trainerMemberId,
      trainerName: t.trainerMemberName,
      trainerAvatarUrl: avatarOf(t.trainerMemberId),
      salesId: t.salesMemberId,
      salesName: t.salesMemberName,
      salesAvatarUrl: avatarOf(t.salesMemberId),
      storeId: t.storeId,        // 店舗フィルタを体験レッスンにも効かせる
      course: t.course,          // 料金区分（未設定＝体験レッスン）
      createdByName: nameOf(t.createdById),
      createdAt: t.createdAt,
      updatedByName: nameOf(t.updatedById),
      updatedAt: t.updatedAt,
      note: t.note,
      handoverNote: t.handoverNote,
      pairCustomerId: t.pairCustomerId,
      pairCustomerName: t.pairCustomerId ? customerNameOf.get(t.pairCustomerId) : undefined,
      pairHandoverNote: t.pairHandoverNote,
      createdById: t.createdById,
      contracted: t.contracted,
    });
  }

  // 個人予定。非公開のものは本人・予定を入れた人・参加者以外には表示しない。
  for (const e of personalEvents) {
    if (e.isPrivate && e.memberId !== member.id && e.createdById !== member.id && !e.participantIds.includes(member.id)) continue;
    items.push({
      id: e.id,
      type: "personal",
      customerName: e.title,
      scheduledAt: e.startAt,
      endAt: e.endAt,
      allDay: e.allDay,
      color: e.color,
      location: e.location,
      note: e.memo,
      status: "scheduled",
      ownerId: e.memberId,
      ownerName: e.memberName,
      ownerAvatarUrl: avatarOf(e.memberId),
      // 他の人が入れた予定なら、入れた人の名前を出す
      createdById: e.createdById ?? e.memberId,
      createdByName: nameOf(e.createdById) ?? e.memberName,
      createdAt: e.createdAt,
      updatedByName: nameOf(e.updatedById),
      updatedAt: e.updatedAt,
      participantIds: e.participantIds,
      participantNames: e.participantIds.map((id) => nameOf(id)).filter((n): n is string => !!n),
      notify: e.notify,
      isPrivate: e.isPrivate,
    });
  }

  // 業務（全件・管理者のみ追加/編集可。割り当てられた担当者のスケジュールにも表示）
  for (const h of hourlyTasks) {
    items.push({
      id: h.id,
      type: "hourly",
      customerName: h.title,
      scheduledAt: h.scheduledAt,
      endAt: h.endAt,
      location: h.location,
      status: h.status,
      trainerId: h.memberId,
      trainerName: h.memberName,
      trainerAvatarUrl: avatarOf(h.memberId),
      createdByName: nameOf(h.createdById),
      createdAt: h.createdAt,
      updatedByName: nameOf(h.updatedById),
      updatedAt: h.updatedAt,
      note: h.note,
    });
  }

  const asStaff = !(isAdmin);
  return (
    <ScheduleClient
      items={items}
      memberName={member.name}
      isAdmin={isAdmin}
      currentMemberId={member.id}
      initialMember={memberParam}
      members={members}
      customers={asStaff ? customersForStaff(customers) : customers}
      sessionPasses={asStaff ? passesForStaff(sessionPasses) : sessionPasses}
      customerPlans={customerPlans}
      lessons={asStaff ? lessonsForStaff(lessons) : lessons}
      rentalGyms={asStaff ? venuesForStaff(rentalGyms) : rentalGyms}
      fctStores={asStaff ? venuesForStaff(fctStores) : fctStores}
      avenirStores={asStaff ? venuesForStaff(avenirStores) : avenirStores}
      venueFees={asStaff ? [] : venueFees}
      stores={asStaff ? venuesForStaff(stores) : stores}
      hourlyTasks={asStaff ? hourlyTasksForStaff(hourlyTasks, member.id) : hourlyTasks}
      loadedSince={since}
      firstTrials={firstTrials}
    />
  );
}
