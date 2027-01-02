import { canSeeContractList } from "@/lib/pipeline-access";
import Link from "next/link";
import { getRoleContext } from "@/lib/commission-roles-data";
import { cn } from "@/lib/cn";
import { Dumbbell, TrendingUp } from "lucide-react";
import { getCurrentMember, ensureMemberLinkCode, getMembersForViewer } from "@/lib/members";
import { isLineConfigured } from "@/lib/line";
import { anyStaffNotifyEnabled } from "@/lib/line-notify";
import { LineLinkCard } from "./line-link-card";
import { getLessons } from "@/lib/lessons";
import { getTrialLessons } from "@/lib/trial-lessons";
import { getCustomers, isFctCustomer } from "@/lib/customers";
import { getAllSessionPasses } from "@/lib/session-passes";
import { getAllCustomerPlans } from "@/lib/customer-plans";
import { getAllPlans, buildLessonFeeMap } from "@/lib/plans-master";
import { getMemberCustomerRates } from "@/lib/commission-rates";
import { getFctStores } from "@/lib/fct-stores";
import { buildTrainerEntries, buildSalesEntries, leadPlannedOwnFor, type CommissionContext, toCommissionMembers } from "@/lib/commissions";
import { GLOBAL_LEAD_MEMBER_ID } from "@/lib/commissions-types";
import { isBillableLessonStatus } from "@/lib/lessons-types";
import {
  pendingTrainerLessons, trainerCommissionInRange, trainerMonthProjection,
  trialConversion, lastMonthSameDayRange, monthToDateRange,
  trainerLessonCountInRange, trialConversionInRange, lastMonthFullRange,
} from "@/lib/trainer-stats";
import { PendingLessonsCard } from "./pending-lessons-card";
import { getConsentRecords } from "@/lib/consent-records";
import { countPendingConsents } from "@/components/trial-entry/trial-entry-guide";
import { todayRows, todayTeamLessonCount, todayMilestones, followUps, myCustomerIds, jstDay } from "@/lib/highlights-types";
import { getPersonalEventsAround } from "@/lib/personal-events";
import { randomQuote } from "@/lib/daily-quote";
import { TodayCard } from "./today-card";
import { weeklyStreak, earnedBadges, earnedToday } from "@/lib/badges-types";
import { missionOfTheDay, tipOfTheDay, fortuneOfTheDay, greeting, seasonal } from "@/lib/daily-cards";
import { starToday } from "@/lib/fortune-of-day";
import { phaseText, phaseLabel, starLabel } from "@/lib/rokusei-content";
import { Confetti } from "@/components/ui/confetti";
import { StreakBadges } from "./streak-badges";
import { nextVisitCoverage, salesMonth, salesStreak, salesBadges } from "@/lib/sales-stats";
import { SalesCard } from "./sales-card";
import { CountUp } from "./count-up";
import { Delta } from "@/components/ui/delta";
import { tieredLessonPricesAll } from "@/lib/session-tiers";
import { companyStats } from "@/lib/company-stats";
import { CompanyCard } from "./company-card";
import { MenuTiles, QuickLinks } from "./menu-tiles";
import { canIssueReceipt } from "@/lib/receipt-access";
import { SectionBox } from "@/components/ui/section-box";
import { Suspense } from "react";
import { CommissionTodoBox, CommissionTodoSkeleton } from "./commission-todo-box";
import { TeamPendingBox } from "./team-pending-box";
import { runOpsChecks } from "@/lib/ops-check";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { randomQuoteEn, missionOfTheDayEn, tipOfTheDayEn, fortuneOfTheDayEn, greetingEn, seasonalEn } from "@/lib/daily-cards-en";

export const dynamic = "force-dynamic";

function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
function isoToMonth(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function yen(n: number) {
  return `¥${n.toLocaleString("ja-JP")}`;
}


export default async function DashboardPage({
  searchParams,
}: {
  /** payout=YYYY-MM … コミッションの支払いの箱で見る月（無ければ先月） */
  searchParams?: Promise<{ payout?: string }>;
}) {
  const payoutMonth = (await searchParams)?.payout;
  // 読み込みは1回にまとめて全部同時に取る（2回に分けると往復のぶんだけ表示が遅れる）。
  // 下で足している「今日のひとこと」「節目」「声かけリスト」は、
  // ここで取ったデータから計算するだけなので、読み込みは1件も増えていない。
  const [
    currentMember, lessons, trialLessons, customers,
    sessionPasses, customerPlans, members, plansMaster, allRates, fctStores, todayEvents, consents,
  ] = await Promise.all([
    getCurrentMember(),
    getLessons(),
    getTrialLessons(),
    getCustomers(),
    getAllSessionPasses(),
    getAllCustomerPlans(),
    getMembersForViewer(),
    getAllPlans(),
    getMemberCustomerRates(),
    getFctStores(),
    // 本日の予定に出す個人予定（面談・訪問など）。今日にかかるぶんだけ読む
    getPersonalEventsAround(jstDay(new Date().getTime())),
    // 同意は届いたのに体験がまだ登録されていない件数（入れ忘れを防ぐ。2026-12-05）
    getConsentRecords(),
  ]);
  const ctx: CommissionContext = {
    // 2027年1月からの報酬（獲得者・調整担当・割合）
    roles: await getRoleContext(),
    customers, sessionPasses, customerPlans,
    members: toCommissionMembers(members),
    // 歩合率は他人ぶんを渡さない（本人または管理者のみ）
    trainerRates: allRates
      .filter((r) => currentMember?.isAdmin || r.memberId === currentMember?.id)
      .map((r) => ({ memberId: r.memberId, customerId: r.customerId, rate: r.rate, fixedAmount: r.fixedAmount })),
    lessonFees: buildLessonFeeMap(plansMaster),
    fctStores: fctStores.map((f) => ({ id: f.id, rate: f.rate })),
    // 段階単価（まとめた人数の合計で単価が変わる契約）。請求書と同じ単価で歩合を出すため
    tieredPrices: tieredLessonPricesAll({ customers, lessons }),
    leadPlannedOwn: leadPlannedOwnFor(lessons, trialLessons, new Date()),
  };

  // ─── 今月サマリー（個人向け） ──────────────────────────
  const mon = thisMonth();
  const myId = currentMember?.id;

  const completedThisMonth = lessons.filter(
    (l) => isBillableLessonStatus(l.status) && isoToMonth(l.scheduledAt) === mon
  );
  const completedTrialsThisMonth = trialLessons.filter(
    (tl) => tl.status === "completed" && isoToMonth(tl.scheduledAt) === mon
  );

  // 自分の今月の予定レッスン（通常レッスンのトレーナー担当分）
  const myScheduledThisMonth = lessons.filter(
    (l) => l.status === "scheduled" && isoToMonth(l.scheduledAt) === mon && l.trainerMemberId === myId
  );

  // 自分の今月の歩合（見込み）
  const contractedTrials = trialLessons.filter((tl) => tl.contracted === true);
  const myTrainerCommission = buildTrainerEntries(completedThisMonth, completedTrialsThisMonth, mon, ctx)
    .find((e) => e.memberId === myId)?.total ?? 0;
  const mySalesCommission = buildSalesEntries(completedThisMonth, contractedTrials, mon, ctx, completedTrialsThisMonth)
    .find((e) => e.memberId === myId)?.total ?? 0;
  const myCommissionThisMonth = myTrainerCommission + mySalesCommission;

  // ─── やる気が出る数字（すべて「自分に払われる歩合」。売上ではない） ───
  const now = new Date();
  // 終わったのに「予定」のままのレッスン。完了にすると歩合になる
  const pendingRows = myId ? pendingTrainerLessons(lessons, trialLessons, myId, now, ctx) : [];
  // 代表だけ：みんなの完了忘れ（業務チェック部と同じ拾い方・過去60日。自分の分は上の pendingRows に出るので除く）
  const teamPending = currentMember?.isOwner
    ? runOpsChecks({ now, lessons, trials: trialLessons }).filter((f) => f.kind === "not-completed" && f.trainerId !== myId)
    : [];
  // 先月の同じ日までと比べる（月の途中でも同じ条件で比べられる）
  const mtd  = monthToDateRange(now);
  const last = lastMonthSameDayRange(now);
  const myThisMtd = myId ? trainerCommissionInRange(lessons, trialLessons, myId, mtd.from, mtd.to, ctx) : 0;
  const myLastMtd = myId ? trainerCommissionInRange(lessons, trialLessons, myId, last.from, last.to, ctx) : 0;
  const diffPercent = myLastMtd > 0 ? Math.round(((myThisMtd - myLastMtd) / myLastMtd) * 100) : null;
  // 本数も同じ条件（先月の同じ日まで）で比べる
  const myCountLastMtd = myId ? trainerLessonCountInRange(lessons, trialLessons, myId, last.from, last.to) : 0;
  // 今月の自分の完了本数。先月と同じ関数で数える（前は今月だけ体験を数えておらず、比べると少なく出ていた）
  const myCountThisMtd = myId ? trainerLessonCountInRange(lessons, trialLessons, myId, mtd.from, mtd.to) : 0;
  // 着地見込み: 今の確定 ＋ 完了待ち ＋ これからの予定
  const pendingTotal = pendingRows.reduce((s, r) => s + r.amount, 0);
  const projection = myId ? trainerMonthProjection(lessons, trialLessons, myId, mon, now, ctx) : { remaining: 0, count: 0 };
  // 統括（サム）だけ：まだ完了していない回のグローバル手当（5%など）も着地見込みに入れる（2027-01-01）
  const leadOf = (ls: typeof lessons, ts: typeof trialLessons) =>
    (buildSalesEntries(ls, [], mon, ctx, ts).find((e) => e.memberId === myId)?.lessons ?? [])
      .filter((l) => l.kind === "lead").reduce((s, l) => s + l.commission, 0);
  const leadRemaining = myId === GLOBAL_LEAD_MEMBER_ID
    ? leadOf(
        [...completedThisMonth, ...lessons.filter((l) => l.status === "scheduled" && isoToMonth(l.scheduledAt) === mon)],
        [...completedTrialsThisMonth, ...trialLessons.filter((t) => t.status === "scheduled" && isoToMonth(t.scheduledAt) === mon)],
      ) - leadOf(completedThisMonth, completedTrialsThisMonth)
    : 0;
  const forecast = myCommissionThisMonth + pendingTotal + projection.remaining + leadRemaining;
  // 着地見込みは「先月の最終結果」と比べる。月末にいくらになるかの話なので、同日までではなく先月まるごと
  const lastFull = lastMonthFullRange(now);
  const myLastMonthFinal = myId ? trainerCommissionInRange(lessons, trialLessons, myId, lastFull.from, lastFull.to, ctx) : 0;
  // 体験の成約率（担当トレーナーまたは担当営業として関わったぶん）
  const conv = myId ? trialConversion(trialLessons, myId, mon) : null;
  const lastConv = myId ? trialConversionInRange(trialLessons, myId, last.from, last.to) : null;

  // 会社全体の数字（全員に見せる）。売上は伸び率(%)だけで、金額は client に渡さない
  const company = companyStats(customers, lessons, trialLessons, ctx, now);

  // ─── 今日のひとこと・節目・声かけリスト（追加の読み込みなし） ───
  // 自分の担当（指導する回＋担当営業のお客さま）だけに絞る
  const mine = { memberId: myId, customerIds: myCustomerIds(customers, myId) };
  // 本日の予定は本人のぶんだけ（レッスン・体験・面談や訪問などの個人予定）。全員ぶんは本数だけ出す
  const rows = todayRows(lessons, trialLessons, todayEvents, now, myId);
  const teamCount = todayTeamLessonCount(lessons, trialLessons, now);
  const milestones = todayMilestones(lessons, trialLessons, now, mine);
  // 声かけリストは「担当営業が自分のお客さま」だけ。自分の持ち場だけが出るようにする。
  const allFollows = followUps(customers, lessons, trialLessons, sessionPasses, customerPlans, now);
  const follows    = allFollows.filter((f) => f.salesMemberId && f.salesMemberId === myId);
  // 担当営業が未設定だと誰の画面にも出ない。管理者にだけ名前を出して、取りこぼしを防ぐ。
  // FCT経由のお客さまはそもそも担当営業が付かない作りなので、ここには入れない。
  const fctIds = new Set(customers.filter(isFctCustomer).map((c) => c.id));
  const unassigned = currentMember?.isAdmin
    ? allFollows.filter((f) => !f.salesMemberId && !fctIds.has(f.customerId))
    : [];
  // 英語に切り替えている人には、日替わりの中身も英語版を出す（lib/daily-cards-en.ts）
  const lang = await getLang();
  const en = lang === "en";
  const pendingConsentCount = countPendingConsents(consents.records);
  const t = makeT(lang);
  // 格言は開くたびに変える（1日1つだと、だんだん見なくなるため）
  const quote      = en ? randomQuoteEn() : randomQuote();
  // 連続記録と称号（自分の担当ぶんだけ）
  const streak = weeklyStreak(lessons, trialLessons, myId, now);
  const badges = earnedBadges(lessons, trialLessons, myId, streak, now);
  // ─── 営業の自分 ───────────────────────────────────────
  const coverage   = nextVisitCoverage(customers, lessons, trialLessons, myId, now);
  const sMonth     = salesMonth(customers, lessons, trialLessons, myId, now);
  const sStreak    = salesStreak(trialLessons, myId, now);
  const sBadges    = salesBadges(trialLessons, myId, sMonth, sStreak, coverage, now);

  const celebrate = earnedToday([...badges, ...sBadges], now);
  const mission = en ? missionOfTheDayEn(now) : missionOfTheDay(now);
  const tip     = en ? tipOfTheDayEn(now) : tipOfTheDay(now);
  const fortune = en ? fortuneOfTheDayEn(now, myId) : fortuneOfTheDay(now, myId);   // 運勢だけは人ごとに変える
  // 生年月日が入っていれば、おみくじの代わりに本人の星まわり（六星占術の考え方）を出す
  // 英語のときは英語の文（lib/rokusei-content-en.ts）
  const lg = en ? "en" : "ja";
  const st = starToday(currentMember?.birthDate, myId, now, lg);
  if (st) {
    fortune.emoji = st.emoji;
    fortune.message = st.summary;
    fortune.star = {
      type: starLabel(st.type, lg), phase: phaseLabel(st.today, lg), name: st.name,
      month: phaseLabel(st.month, lg), monthName: phaseText(st.month, lg).name, tip: st.tip,
    };
  }
  const hello   = en ? greetingEn(now) : greeting(now);
  const season  = en ? seasonalEn(now) : seasonal(now);

  // LINE通知の連携カード（トークン設定済み かつ 従業員向け通知が1つでも有効なときのみ表示）
  const lineEnabled = isLineConfigured() && anyStaffNotifyEnabled();
  const lineLinked = !!currentMember?.lineUserId;
  const lineCode = lineEnabled && currentMember && !lineLinked
    ? await ensureMemberLinkCode(currentMember.id)
    : null;

  return (
    <div className="p-3 md:p-5 max-w-6xl mx-auto">
      {celebrate && <Confetti />}

      {/* あいさつ・季節のひとこと */}
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <p className="text-sm font-bold text-gray-900">
          {hello}{currentMember?.name ? (en ? `, ${currentMember.name}` : `、${currentMember.name}さん`) : ""}
        </p>
        {season && (
          <p className="text-xs text-gray-500">
            <span className="mr-1">{season.emoji}</span>{season.text}
          </p>
        )}
      </div>

      {/* 会社のポータルらしい2列（スマホは1列）。左＝今日と今月、右＝メニューと自分のこと */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-start">
        <div className="space-y-3 min-w-0">
          {/* 日替わりの1枚・本日の予定・節目 */}
          <TodayCard rows={rows} teamCount={teamCount} milestones={milestones} quote={quote} mission={mission} tip={tip} fortune={fortune} lang={lang} />

          {/* 代表だけ：先月ぶんのコミッションの明細・振込が済んだか（別に読むので、ほかの表示は待たせない） */}
          {currentMember?.isOwner && (
            <Suspense key={payoutMonth ?? "default"} fallback={<CommissionTodoSkeleton />}>
              <CommissionTodoBox month={payoutMonth} />
            </Suspense>
          )}

          {/* 完了にしていないレッスン（完了＝歩合になる） */}
          {pendingRows.length > 0 && <PendingLessonsCard rows={pendingRows} />}

          {/* 同意は届いたのに、体験がまだ登録されていない（入れ忘れを防ぐ。2026-12-05 尚樹「体験いれるの忘れないように」） */}
          {pendingConsentCount > 0 && (
            <Link href="/master/consents" className="flex items-start gap-2 border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition">
              <span aria-hidden>⚠️</span>
              <span>{t(`同意は届いたのに、体験がまだ登録されていない人が ${pendingConsentCount}件 → 同意の記録で「体験レッスンを登録」`, `${pendingConsentCount} consent(s) with no trial registered yet → "Register trial" in Consent records`)}</span>
            </Link>
          )}

          {/* 代表だけ：ほかの人が完了にしていないレッスン・体験 */}
          <TeamPendingBox findings={teamPending} />

          {/* 今月のFIT STAGE（全員に見せる。金額は出さない） */}
          <CompanyCard stats={company} lang={lang} />
        </div>

        <div className="space-y-3 min-w-0">
          {/* 目的別で探す（トレーナーだけ。よくやる作業へ1回で行くので、メニューより上に。2026-12-05） */}
          <QuickLinks isAdmin={currentMember?.isAdmin ?? false} lang={lang} />

          {/* メニュー（目次と同じ行き先をタイルで） */}
          <MenuTiles isAdmin={currentMember?.isAdmin ?? false} canContracts={canSeeContractList(currentMember)} canReceipt={canIssueReceipt(currentMember)} lang={lang} />

          {/* 今月の自分 */}
          <SectionBox title={t("今月の自分", "My month")} action={{ label: t("歩合の内訳", "Commission details"), href: "/commissions" }}>
            <div className="grid grid-cols-2">
              <Link href="/commissions" className="p-3 hover:bg-gray-50 transition">
                <p className="text-[11px] text-gray-500 flex items-center gap-1"><TrendingUp size={11} /> {t("自分の歩合", "My commission")}</p>
                <CountUp value={myCommissionThisMonth} prefix="¥" className="block text-2xl font-bold text-blue-700" />
                {diffPercent !== null && (
                  <p className={cn("text-[11px] mt-0.5 font-semibold", diffPercent >= 0 ? "text-green-600" : "text-gray-400")}>
                    {t("先月の同日", "Same day last month")} {yen(myLastMtd)} {t("と比べて", "→")} {diffPercent >= 0 ? "+" : ""}{diffPercent}%
                  </p>
                )}
              </Link>
              <div className="p-3 border-l border-[var(--portal-line)]">
                <p className="text-[11px] text-gray-500 flex items-center gap-1"><Dumbbell size={11} /> {t("自分のレッスン", "My sessions")}</p>
                <p className="flex items-baseline">
                  <CountUp value={myCountThisMtd} className="text-2xl font-bold text-blue-700" />
                  <span className="text-xs font-bold ml-0.5">{t("本", "")}</span>
                  <Delta now={myCountThisMtd} prev={myCountLastMtd} goodWhenUp />
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {t("このあとの予定", "Upcoming")} {myScheduledThisMonth.length}{t("件", "")}
                  {myCountLastMtd > 0 && <>{t("・", " · ")}{t("先月の同日", "same day last month")} {myCountLastMtd}{t("本", "")}</>}
                </p>
              </div>
            </div>
            {/* 着地見込みと成約率 */}
      {(projection.count > 0 || pendingTotal > 0 || (conv && conv.held > 0)) && (
        <div className="border-t border-[var(--portal-line)] p-3 space-y-3">
          {(projection.count > 0 || pendingTotal > 0) && (
            <div>
              <p className="text-xs font-semibold text-gray-500">{t("今月の着地見込み", "Month-end forecast")}</p>
              <p className="text-xl font-bold text-gray-900 mt-0.5 flex items-baseline">
                {yen(forecast)}
                <Delta now={forecast} prev={myLastMonthFinal} goodWhenUp />
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {t("いまの確定", "Confirmed")} {yen(myCommissionThisMonth)}
                {pendingTotal > 0 && ` ＋ ${t("完了待ち", "not marked done")} ${yen(pendingTotal)}`}
                {projection.count > 0 && ` ＋ ${t(`これからの予定${projection.count}件`, `${projection.count} upcoming`)} ${yen(projection.remaining)}`}
              </p>
              {myLastMonthFinal > 0 && (
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {t("先月は最終", "Last month final")} {yen(myLastMonthFinal)}
                  {forecast > myLastMonthFinal
                    ? t(`・このペースなら ${yen(forecast - myLastMonthFinal)} 上まわります`, ` · on pace to beat it by ${yen(forecast - myLastMonthFinal)}`)
                    : t(`・あと ${yen(myLastMonthFinal - forecast)} で先月に並びます`, ` · ${yen(myLastMonthFinal - forecast)} more to match it`)}
                </p>
              )}
            </div>
          )}
          {conv && conv.held > 0 && (
            <div className={cn(projection.count > 0 || pendingTotal > 0 ? "pt-3 border-t border-gray-100" : "")}>
              <p className="text-xs font-semibold text-gray-500">{t("今月の体験の成約率", "Trial close rate this month")}</p>
              <p className="text-xl font-bold text-gray-900 mt-0.5">
                {conv.rate}% <span className="text-sm font-medium text-gray-500">{t(`（${conv.held}件中 ${conv.contracted}件）`, `(${conv.contracted} of ${conv.held})`)}</span>
                <Delta now={conv.rate ?? 0} prev={lastConv?.rate} goodWhenUp />
              </p>
              {lastConv && lastConv.rate != null && (
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {t(`先月の同日まで ${lastConv.rate}%（${lastConv.held}件中 ${lastConv.contracted}件）`, `Same day last month ${lastConv.rate}% (${lastConv.contracted} of ${lastConv.held})`)}
                </p>
              )}
              {conv.unknown > 0 && (
                <Link href="/lessons/trial" className="text-[11px] text-amber-700 mt-0.5 inline-block hover:underline">
                  {t(`結果が未入力の体験が${conv.unknown}件あります →`, `${conv.unknown} trial result(s) not entered →`)}
                </Link>
              )}
            </div>
          )}
        </div>
      )}

          </SectionBox>

          {/* 連続記録と称号（レッスンの連続と成約の連続を1枚に） */}
          <StreakBadges streak={streak} badges={badges} salesStreak={sStreak} salesBadges={sBadges} lang={lang} />

          {/* 営業の自分。声をかけたい人もこの中の一番下に */}
          <SalesCard coverage={coverage} month={sMonth} follows={follows} unassigned={unassigned} lang={lang} />

          {lineEnabled && (
            <LineLinkCard linked={lineLinked} code={lineCode} oaUrl={process.env.LINE_OA_URL} />
          )}
        </div>
      </div>
    </div>
  );
}
