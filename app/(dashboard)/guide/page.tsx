import { canIssueReceipt } from "@/lib/receipt-access";
import Link from "next/link";
import { ChevronRight, Send } from "lucide-react";
import { getCurrentMember } from "@/lib/members";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";
import { visibleNavGroups, navLabel, navGroupTitle, navDesc } from "@/components/layout/nav-config";
import { PageTitle } from "@/components/ui/page-title";
import { SectionBox } from "@/components/ui/section-box";
import { TrialEntryGuide, countPendingConsents } from "@/components/trial-entry/trial-entry-guide";
import { getConsentRecords } from "@/lib/consent-records";

export const dynamic = "force-dynamic";

/**
 * 「使い方マニュアル」（前の名前は「ポータルの地図」）。どこに何があるかを1枚で見せる（2026-12-05 尚樹「皆にわかるようにしてよ。どこに何があるかとかカテゴリーとか」）。
 *
 * ① こんなときは、ここ … やりたいこと → 行き先（メニューのどこにあるか）
 * ② メニューの全体 … 左のメニューのまとまりごとに、各画面のひとこと説明（nav-config.ts の desc をそのまま使う）
 * ③ マスタ管理の中 … 設定の画面の一覧
 * 画面を足したり名前を変えたら、nav-config.ts の desc と、下の TASKS・MASTER を直す。
 * 管理者だけの画面は、管理者にしか出さない。
 */

type Task = { ja: string; en: string; where: string; whereEn: string; href: string; adminOnly?: boolean; staffOnly?: boolean; send?: boolean };

const TASKS: { group: string; groupEn: string; items: Task[] }[] = [
  { group: "毎日のこと", groupEn: "Every day", items: [
    { ja: "今日・今週の予定を見る", en: "See today's or this week's sessions", where: "スケジュール", whereEn: "Schedule", href: "/schedule" },
    { ja: "レッスンを追加する・完了にする（完了にすると歩合になる）", en: "Add a session or mark it done (done = commission)", where: "レッスン ＞ 通常レッスン（ダッシュボードの「完了にしていないレッスン」からも）", whereEn: "Lessons > Regular (also from \"unfinished sessions\" on the dashboard)", href: "/lessons/regular" },
    { ja: "やることを確かめる", en: "Check your to-do list", where: "やること", whereEn: "To-do", href: "/tasks" },
  ] },
  { group: "体験・入会", groupEn: "Trials and joining", items: [
    { ja: "体験の前に、お客様にリンクを送る（日程が決まっている人／まだの人）", en: "Send a link to a customer before the trial (date decided / not decided)", where: "お客様に送る（左のメニュー「お客さま」）", whereEn: "Send to customer (menu: Customers)", href: "/send?type=agree", send: true },
    { ja: "日程は決まったけど目的をまだ聞いていない人に、カウンセリングシート（同意込み）を送る", en: "Send the counseling sheet (with consent) to a customer whose date is decided but whose goals you haven't heard", where: "お客様に送る（左のメニュー「お客さま」）", whereEn: "Send to customer (menu: Customers)", href: "/send?type=sheet", send: true },
    { ja: "体験レッスンを入れる", en: "Add a trial session", where: "レッスン ＞ 体験レッスン", whereEn: "Lessons > Trial lessons", href: "/lessons/trial" },
    { ja: "お客様が書いたもの（体験予約・同意・入会申込）を見る", en: "See what customers sent (trial bookings, consents, applications)", where: "お客様の記入", whereEn: "Customer forms", href: "/intake" },
    { ja: "同意から体験を登録する", en: "Register a trial from a consent", where: "お客様の記入 ＞ 同意の記録", whereEn: "Customer forms > Consent records", href: "/master/consents" },
    { ja: "入会フォームをお客様に渡す（QR・リンク）", en: "Give a customer the membership form (QR / link)", where: "お客様に送る（左のメニュー「お客さま」）", whereEn: "Send to customer (menu: Customers)", href: "/send?type=join", send: true },
    { ja: "店舗のLINEを友だち追加してもらう（QR・リンク）", en: "Have a customer add the studio LINE (QR / link)", where: "お客様に送る（左のメニュー「お客さま」）", whereEn: "Send to customer (menu: Customers)", href: "/send?type=line", send: true },
    { ja: "入会申し込みを「対応済み」にする", en: "Mark a membership form as done", where: "お客様の記入 ＞ 入会申し込み", whereEn: "Customer forms > Applications", href: "/master/applications" },
  ] },
  { group: "お客様・回数券", groupEn: "Customers and passes", items: [
    { ja: "お客様の連絡先・回数券・入金・レッスンを見る、直す（名前を押すと、その人のページ）", en: "See or edit a customer's contact, passes, payments and sessions (tap a name for their page)", where: "顧客", whereEn: "Customers", href: "/master/customers" },
    { ja: "お客様が公式LINE（店舗・出張）に送ってきたメッセージを見る", en: "See messages customers sent to the official LINE", where: "公式LINEの受信", whereEn: "LINE inbox", href: "/line-inbox", adminOnly: true },
    { ja: "メールを読む（FIT STAGE に届いたメール。info@ 宛てなど）", en: "Read emails sent to FIT STAGE (info@ etc.)", where: "メールの受信箱", whereEn: "Mail inbox", href: "/mail-inbox", adminOnly: true },
    { ja: "メールを読む（英語のメールと、トレーナーの応募）", en: "Read emails (English emails and trainer applications)", where: "メールの受信箱", whereEn: "Mail inbox", href: "/mail-inbox", staffOnly: true },
    { ja: "LINE・メールで話している新規のお客さまが、どこまで進んでいるか確かめる", en: "Check how far each new client on LINE / email has got", where: "新規のお客さま", whereEn: "New clients", href: "/leads" },
    { ja: "回数券の残りを見る・回数券を追加する", en: "See sessions left / add a session pass", where: "回数券", whereEn: "Session passes", href: "/plans" },
  ] },
  { group: "トレーナー・採用", groupEn: "Trainers and hiring", items: [
    { ja: "トレーナーの応募者に連絡したか・面談の日程を確かめる", en: "Check trainer applicants (contacted or not, interview dates)", where: "トレーナー応募", whereEn: "Trainer applicants", href: "/recruits" },
    { ja: "だれがどのチーム・どのエリアかを見る", en: "See who is on which team and in which area", where: "組織図", whereEn: "Organization", href: "/org" },
    { ja: "いまいるトレーナー・スタッフを見る", en: "See current trainers and staff", where: "トレーナー・スタッフ", whereEn: "Trainers & staff", href: "/master/members" },
  ] },
  { group: "お金・決まり", groupEn: "Money and rules", items: [
    { ja: "自分の歩合を見る", en: "See your commission", where: "歩合", whereEn: "Commission", href: "/commissions" },
    { ja: "料金・キャンセルの決まり、会社の考え方を確かめる", en: "Check prices, cancellation rules and company vision", where: "ビジョン・ルール", whereEn: "Vision & rules", href: "/wiki" },
    { ja: "お客様の月の請求書を出す", en: "Issue a monthly invoice", where: "請求書", whereEn: "Invoices", href: "/invoices", adminOnly: true },
    { ja: "入金が済んだか確かめる", en: "Check payments", where: "入金", whereEn: "Payments", href: "/admin/payments", adminOnly: true },
    { ja: "トレーナーの月の明細を出す", en: "Issue trainer statements", where: "歩合 ＞ コミッション明細", whereEn: "Commission > Statements", href: "/commissions/statement", adminOnly: true },
    { ja: "全体の売上・利益を見る", en: "See total sales and profit", where: "経営の数字", whereEn: "Business numbers", href: "/admin/dashboard", adminOnly: true },
  ] },
  { group: "設定", groupEn: "Settings", items: [
    { ja: "店舗・回数券の種類・担当者・レンタルジムの設定を見る（足す・直すのは管理者）", en: "See settings: stores, pass types, staff, rental gyms (admins edit them)", where: "マスタ管理", whereEn: "Master data", href: "/master", staffOnly: true },
    { ja: "店舗・回数券の種類・担当者・レンタルジムを足す、直す", en: "Add or edit stores, pass types, staff, rental gyms", where: "マスタ管理", whereEn: "Master data", href: "/master", adminOnly: true },
  ] },
];

const MASTER: { ja: string; en: string; desc: string; descEn: string; href: string; adminOnly?: boolean }[] = [
  { ja: "担当者マスタ", en: "Staff", desc: "スタッフ・担当者", descEn: "Staff members", href: "/master/members" },
  { ja: "店舗マスタ", en: "Stores", desc: "店舗の名前・住所", descEn: "Store names and addresses", href: "/master/stores" },
  { ja: "プランマスタ", en: "Plans", desc: "各コースの標準金額", descEn: "Standard price of each course", href: "/master/plans" },
  { ja: "レンタルジムマスタ", en: "Rental gyms", desc: "レンタルジムの名前・住所・料金", descEn: "Rental gym names, addresses, fees", href: "/master/rental-gyms" },
  { ja: "FCT店舗マスタ", en: "FCT stores", desc: "FCT店舗の名前・住所・利用料", descEn: "FCT store names, addresses, fees", href: "/master/fct-stores" },
  { ja: "アヴニール店舗マスタ", en: "Avenir stores", desc: "アヴニール店舗の名前・住所・利用料", descEn: "Avenir store names, addresses, fees", href: "/master/avenir-stores" },
  { ja: "顧客ごとの会場料金", en: "Venue fees per customer", desc: "同じ会場でもお客様によって料金が違うとき", descEn: "When the same venue costs differently per customer", href: "/master/venue-fees", adminOnly: true },
  { ja: "毎月の請求項目", en: "Monthly items", desc: "レッスン料とは別に毎月つける項目", descEn: "Items billed monthly besides sessions", href: "/master/monthly-items", adminOnly: true },
  { ja: "経費マスタ", en: "Expenses", desc: "家賃・広告費など", descEn: "Rent, ads and other costs", href: "/master/expenses", adminOnly: true },
  { ja: "素材マスタ", en: "Materials", desc: "ロゴ・画像素材", descEn: "Logos and images", href: "/master/materials" },
  { ja: "キーワードマスタ", en: "Keywords", desc: "HPの検索キーワード", descEn: "Website search keywords", href: "/master/keywords" },
];


/**
 * 使い方マニュアル（2026-12-23 尚樹「ポータルの地図みたいなのを、みんな向けに体験とか入力とかのマニュアルにしてほしい」）。
 * 決まりは同日に尚樹に確かめた：確定メールは体験を入れた人がその場で／体験が終わったら「入会したか」を選ぶだけで完了にもなる
 * （別に「実施済み」にしなくてよい）／回数券の登録はあいみさんか尚樹さん（トレーナーは足せない）、入金の記録は尚樹さん／レッスンは当日までにポータルに登録。
 * 決まりや画面が変わったら、ここを直す。
 */
type Step = { ja: string; en: string; dja: string; den: string; href?: string; link?: string; linkEn?: string };
const MANUAL: { id: string; ja: string; en: string; steps: Step[] }[] = [
  { id: "trial", ja: "体験レッスン", en: "Trial sessions", steps: [
    { ja: "日程が決まったら、その日のうちにポータルに入れる", en: "Enter it in the portal the same day the date is set",
      dja: "入れ方は下の「体験の入れ方（4つ）」のどれか。HPのフォームから来た人は自動で入っているので、手で足さない（2件になります）。",
      den: "Use one of the 4 ways below. Website bookings are added automatically — don't add them again by hand." },
    { ja: "入れたら：足りないものを送る（カウンセリングシートか同意）", en: "After entering it: send what's missing (counselling sheet or consent)",
      dja: "「新規のお客さま」の上の「日程が決まった人（体験まで）」に、その人が出ます。目的・体の状態も同意もまだなら「カウンセリングシート」（同意もこれ1つで済む）、目的は聞いてあるなら「同意のリンク」を送る。HPの体験予約フォームから来た人は、どちらももう入っているので送りません。",
      den: "The person appears under \"Trial booked\" at the top of New clients. If purpose/health and consent are both missing, send the counselling sheet (it covers the consent too); if you already know their purpose, send the consent link. People from the website booking form already have both — don't send anything.",
      href: "/leads", link: "新規のお客さまへ", linkEn: "New clients" },
    { ja: "日時が決まったら「確定メール」を送る", en: "Once the time is set, send the confirmation email",
      dja: "体験レッスンの画面で、その体験の「確定メール」を押す。入れた人が送ります。メールの無いお客様には、LINE・WhatsApp で日時と場所を伝えてください。",
      den: "On the trial screen, press \"Confirmation email\" for that trial. Whoever entered it sends it. If there's no email, send the date and place on LINE / WhatsApp.",
      href: "/lessons/trial", link: "体験レッスンへ", linkEn: "Trial lessons" },
    { ja: "前日：知らせが来たら確認の連絡", en: "Day before: follow up if you get a notice",
      dja: "前日のお知らせメールは自動でお客様に届きます。前日18時に「予約の確認がまだ」「同意がまだ」の人が LINE で届いたら、電話か LINE で確かめてください。",
      den: "The reminder email goes to the customer automatically. If you get a LINE at 18:00 about an unconfirmed booking or missing consent, call or message them." },
    { ja: "終わったら：「入会したか」を選んで、引き継ぎメモを書く", en: "After the trial: choose whether they joined and write a handover note",
      dja: "担当トレーナーが、体験の「契約結果」で 契約成功／見送り を選び、体の状態・目標・次にやることをメモに書く。これを選ぶと体験は完了にもなります（別に「実施済み」にしなくて大丈夫）。ダッシュボードの「完了にしていないレッスン」にも体験が一緒に出ます。入会フォームが届いた人は、自動で契約成功になります。",
      den: "The trainer opens the trial's result, chooses Signed up / Not signed, and notes their condition, goals and next steps. That also marks the trial done — no separate step. Trials also show in \"unfinished sessions\" on the dashboard. If the membership form arrives, it's marked signed up automatically.",
      href: "/dashboard", link: "ダッシュボードへ", linkEn: "Dashboard" },
    { ja: "入会したら：あいみさんか尚樹さんに回数券を登録してもらう", en: "If they join: Aimi or Naoki adds the session pass",
      dja: "トレーナーは、何回券を買ったかをあいみさんか尚樹さんに伝えてください。登録はお客様のページか「回数券」の画面で、金額は料金表のとおり自動で入ります。お金を受け取ったことの記録（入金）は尚樹さんがします。",
      den: "Trainers tell Aimi or Naoki which pass they bought. It is added on the customer's page or the Session passes screen, and the price comes from the price list. Naoki records the payment.",
      href: "/plans", link: "回数券へ", linkEn: "Session passes" },
  ] },
  { id: "lesson", ja: "通常レッスン", en: "Regular sessions", steps: [
    { ja: "レッスンは、当日までに必ずポータルに入れる", en: "Every session must be in the portal by the day of the session",
      dja: "基本は FIT STAGE（尚樹さん・あいみさん）が入れます。トレーナーが入れてもかまいません。入っていないレッスンは、スケジュールにも歩合にも出ません。",
      den: "Usually FIT STAGE enters them; trainers may too. A session that isn't entered won't show on the schedule or in commission.",
      href: "/lessons/regular", link: "通常レッスンへ", linkEn: "Regular sessions" },
    { ja: "回数券のお客様は、回数券を付ける", en: "For pass holders, attach the pass",
      dja: "レッスンを入れるときに、そのお客様の回数券を選ぶ。付けると残りの回数が1つ減ります。",
      den: "When entering the session, choose the customer's pass. The sessions-left count goes down by one." },
    { ja: "終わったら「完了」にする", en: "Mark it done afterwards",
      dja: "ダッシュボードの「完了にしていないレッスン」から押せます。完了にすると歩合に入ります。",
      den: "Use \"unfinished sessions\" on the dashboard. Done sessions count toward commission.",
      href: "/dashboard", link: "ダッシュボードへ", linkEn: "Dashboard" },
    { ja: "キャンセルの入れ方", en: "How to enter a cancellation",
      dja: "前日21時までの連絡は「キャンセル」（料金なし）。それより後と、連絡のない欠席は「当日キャンセル」（1回分の料金をいただき、トレーナーの報酬も出ます）。当日キャンセルでも料金をいただかないと決めたときは「キャンセル」で入れてください。",
      den: "Notice by 9 p.m. the day before = \"Cancelled\" (no charge). Later, or a no-show = \"Late cancellation\" (one session charged, trainer is paid). If you decide not to charge a late cancellation, enter it as \"Cancelled\"." },
  ] },
  { id: "customer", ja: "お客様のこと（回数券・入金も）", en: "Customers (passes and payments too)", steps: [
    { ja: "お客様のことは、お客様のページでまとめて", en: "Do everything for a customer on their page",
      dja: "「顧客」で名前を押すと、そのお客様のページが開きます。連絡先・回数券・入金・体験とレッスン・お客様が書いたものが1ページにあり、そこで直せます。",
      den: "Tap a name in Customers to open their page: contact, passes, payments, trials and sessions, and what they sent — all in one place, editable there.",
      href: "/master/customers", link: "顧客へ", linkEn: "Customers" },
    { ja: "入金と領収書", en: "Payments and receipts",
      dja: "受け取ったお金の記録は尚樹さんがします。「入金済み」になったものは、尚樹さんとあいみさんが領収書を作れます（お客様のページか「入金」の画面から）。月の分が全部入金済みのお客さまは、「入金」の画面で1か月分を1枚にまとめた領収書も作れます。請求書の画面は、請求書を作って送るだけの所です。",
      den: "Naoki records payments. Once paid, Naoki and Aimi can make receipts (on the customer's page or the Payments screen). When a customer's month is fully paid, the Payments screen can also make one receipt for the whole month. The Invoices screen is only for making and sending invoices." },
  ] },
];

export default async function GuidePage() {
  const [me, lang, consents] = await Promise.all([getCurrentMember(), getLang(), getConsentRecords()]);
  const isAdmin = me?.isAdmin ?? false;
  const t = makeT(lang);
  const en = lang === "en";
  const groups = visibleNavGroups(isAdmin, me?.isOwner ?? false, canIssueReceipt(me)).map((g) => ({ ...g, items: g.items.filter((n) => n.href !== "/guide") }));

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto pb-10 space-y-4">
      <PageTitle
        title={t("使い方マニュアル", "How-to manual")}
        sub={t("体験・レッスン・お客様のことのやり方と、どこに何があるか。", "How to handle trials, sessions and customers, and where everything is.")}
      />

      <nav className="flex flex-wrap gap-1.5 text-xs">
        {[...MANUAL.map((m) => ({ id: m.id, label: en ? m.en : m.ja })), { id: "where", label: t("こんなときは、ここ", "I want to…") }, { id: "menu", label: t("メニューの全体", "The whole menu") }].map((x) => (
          <a key={x.id} href={`#${x.id}`} className="border border-[var(--portal-line)] bg-white px-2.5 py-1.5 font-bold text-[var(--portal-navy)] hover:bg-gray-50">{x.label}</a>
        ))}
      </nav>

      {MANUAL.map((m) => (
        <div key={m.id} id={m.id} className="scroll-mt-20 space-y-3">
          <SectionBox title={en ? m.en : m.ja}>
            <ol className="divide-y divide-[var(--portal-line)]">
              {m.steps.map((st, i) => (
                <li key={st.ja} className="flex gap-3 px-3 py-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--portal-navy)] text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900">{en ? st.en : st.ja}</p>
                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">{en ? st.den : st.dja}</p>
                    {st.href && (
                      <Link href={st.href} className="inline-flex items-center gap-0.5 mt-1.5 text-xs font-bold text-blue-700 hover:underline">
                        {en ? st.linkEn : st.link}<ChevronRight size={13} />
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </SectionBox>
          {/* 体験の入れ方（4つ）。体験は入れ忘れると、スケジュールにも歩合にも出ない */}
          {m.id === "trial" && <TrialEntryGuide lang={lang} pendingConsents={countPendingConsents(consents.records)} />}
        </div>
      ))}

      <div id="where" className="scroll-mt-20" />
      <SectionBox title={t("こんなときは、ここ", "I want to…")}>
        <div className="divide-y divide-[var(--portal-line)]">
          {TASKS.map((g) => {
            const items = g.items.filter((i) => (!i.adminOnly || isAdmin) && (!i.staffOnly || !isAdmin));
            if (items.length === 0) return null;
            return (
              <div key={g.group} className="px-3 py-2.5">
                <p className="text-[11px] font-bold text-gray-500 mb-1.5">{en ? g.groupEn : g.group}</p>
                <ul className="space-y-1.5">
                  {items.map((i) => (
                    <li key={i.ja + i.href}>
                      <Link href={i.href} className="flex items-center gap-2 bg-blue-50 border border-[var(--portal-line)] px-2.5 py-2 hover:bg-blue-100 transition">
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-bold text-gray-900">{en ? i.en : i.ja}</span>
                          <span className="block text-[11px] text-blue-700 mt-0.5">
                            {i.send && <Send size={11} className="inline mr-1 -mt-0.5" />}→ {en ? i.whereEn : i.where}
                          </span>
                        </span>
                        <ChevronRight size={15} className="text-blue-700 flex-shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </SectionBox>

      <div id="menu" className="scroll-mt-20" />
      <SectionBox title={t("メニューの全体（まとまりごと）", "The whole menu, by group")}>
        <div className="divide-y divide-[var(--portal-line)]">
          {groups.map((g) => (
            <div key={g.title} className="px-3 py-2.5">
              <p className="text-xs font-bold text-gray-900 mb-1.5 flex items-center gap-1.5">
                <span aria-hidden className="w-1.5 h-1.5 bg-[var(--portal-gold)]" />{navGroupTitle(g, lang)}
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {g.items.map((n) => {
                  const Icon = n.icon;
                  const inner = (
                    <>
                      {Icon && <Icon size={16} className="text-[var(--portal-navy)] flex-shrink-0 mt-0.5" />}
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-gray-900">{navLabel(n, lang)}</span>
                        <span className="block text-[11px] text-gray-500 mt-0.5">{navDesc(n, lang)}</span>
                      </span>
                    </>
                  );
                  const cls = "flex items-start gap-2 border border-[var(--portal-line)] bg-white px-2.5 py-2 hover:bg-gray-50 transition h-full";
                  return (
                    <li key={n.href}>
                      {n.external
                        ? <a href={n.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
                        : <Link href={n.href} className={cls}>{inner}</Link>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </SectionBox>

      <SectionBox title={t("マスタ管理の中（設定）", "Inside Master data (settings)")} action={{ label: t("マスタ管理へ", "Open"), href: "/master" }}>
        <ul className="grid gap-1.5 sm:grid-cols-2 p-3">
          {MASTER.filter((m) => !m.adminOnly || isAdmin).map((m) => (
            <li key={m.href}>
              <Link href={m.href} className="block border border-[var(--portal-line)] bg-white px-2.5 py-2 hover:bg-gray-50 transition h-full">
                <span className="block text-xs font-bold text-gray-900">{en ? m.en : m.ja}</span>
                <span className="block text-[11px] text-gray-500 mt-0.5">{en ? m.descEn : m.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </SectionBox>
    </div>
  );
}
