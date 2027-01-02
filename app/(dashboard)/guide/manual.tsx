import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SectionBox } from "@/components/ui/section-box";

/**
 * 使い方の文（/guide「ポータルの使い方」と /guide/trial「体験の入力の仕方」）。
 * 2026-12-23 尚樹「みんな向けに体験とか入力とかのマニュアルに」→ 2027-01-02「使い方が体験だけになってるので、ポータルの使い方に。体験は体験で、体験の入力の仕方に」で2ページに分けた。
 * 決まりは 2026-12-23 に尚樹に確かめた：確定メールは体験を入れた人がその場で／体験が終わったら「入会したか」を選ぶだけで完了にもなる
 * （別に「実施済み」にしなくてよい）／回数券の登録はあいみさんか尚樹さん（トレーナーは足せない）、入金の記録は尚樹さん／レッスンは当日までにポータルに登録。
 * 決まりや画面のボタンの名前が変わったら、ここを直す。
 */
export type Step = { ja: string; en: string; dja: string; den: string; href?: string; link?: string; linkEn?: string };
export type Manual = { id: string; ja: string; en: string; steps: Step[] };

/** ポータルの使い方（/guide） */
export const PORTAL_MANUAL: Manual[] = [
  { id: "start", ja: "はじめに（最初に1回だけ）", en: "Getting started (once)", steps: [
    { ja: "ログインして、自分のパスワードを決める", en: "Log in and set your own password",
      dja: "メールと、もらった最初のパスワードで入ります。次の画面で、自分のパスワードを決めてください（8文字以上。数字だけはできません）。",
      den: "Log in with your email and the first password you were given. Then set your own password (8+ characters, not numbers only)." },
    { ja: "スマホのホーム画面に置く", en: "Put it on your phone's home screen",
      dja: "iPhone は Safari の共有ボタン（四角に上矢印）→「ホーム画面に追加」。次からはアプリのように開けます。",
      den: "On iPhone: Safari's share button (square with an arrow) → \"Add to Home Screen\". It then opens like an app." },
    { ja: "LINE の通知をつなぐ", en: "Connect LINE notifications",
      dja: "ダッシュボードの「LINE通知」で公式アカウントを友だち追加して、出ているコードをトークに送ります。「連携済み」と出たら終わりです。",
      den: "On the dashboard, under \"LINE notifications\", add the official account and send it the code shown. Done when it says \"Connected\".",
      href: "/dashboard", link: "ダッシュボードへ", linkEn: "Dashboard" },
    { ja: "英語に切り替える・パスワードを変える", en: "Switch language / change your password",
      dja: "メニューのいちばん下にあります（スマホは上の ≡ を押すとメニューが出ます）。",
      den: "Both are at the bottom of the menu (on a phone, tap ≡ at the top to open it)." },
  ] },
  { id: "daily", ja: "毎日すること", en: "Every day", steps: [
    { ja: "ダッシュボードで、今日の予定を見る", en: "Check today on the dashboard",
      dja: "ログインすると最初に出る画面です。「本日の予定」に、自分の今日のレッスン・体験・予定が時間順に並びます。",
      den: "It's the first screen after login. \"Today\" lists your sessions, trials and events in time order.",
      href: "/dashboard", link: "ダッシュボードへ", linkEn: "Dashboard" },
    { ja: "レッスンの前に、前回の記録を読む", en: "Before a session, read the last notes",
      dja: "スケジュールでその予定を押すと、体験のときの目的と、前回までの記録が出ます。ほかの人が担当した回も読めます。",
      den: "Tap the session in Schedule to see the client's goals and notes from past sessions, including ones other trainers ran.",
      href: "/schedule", link: "スケジュールへ", linkEn: "Schedule" },
    { ja: "終わったら「完了にする」を押す", en: "Afterwards, press \"Mark done\"",
      dja: "押せるのは担当した本人だけです。完了にしないと、歩合に入りません。忘れた分は、ダッシュボードの「完了にしていないレッスン」に残ります。",
      den: "Only the trainer who ran it can press it. Sessions that aren't marked done don't count toward commission. Missed ones stay under \"unfinished sessions\" on the dashboard." },
    { ja: "「今日やったことを記録する」を書く", en: "Write today's session notes",
      dja: "同じ予定を開いた中にあります。種目・重さ・回数と、体の様子を短く。次に担当する人がここを読みます。",
      den: "It's inside the same session. Briefly note exercises, weights, reps and how they felt. The next coach reads this." },
  ] },
  { id: "schedule", ja: "スケジュール", en: "Schedule", steps: [
    { ja: "見方を選ぶ", en: "Choose a view",
      dja: "「リスト」「時間軸」「カレンダー」で切り替えます。カレンダーは2本指で拡大できます。ほかの人の予定は「絞り込み」で担当者を選ぶと見られます。",
      den: "Switch between List, Timeline and Calendar. Pinch to zoom the calendar. Use Filters to see another person's schedule.",
      href: "/schedule", link: "スケジュールへ", linkEn: "Schedule" },
    { ja: "予定を入れる", en: "Add something",
      dja: "カレンダーの日のいちばん下の「＋」を押して、「通常レッスン」か「個人予定」を選びます（入れられるものは人によって違います）。体験だけは、ここではなく「体験の入力の仕方」のとおりに入れます。",
      den: "Tap \"+\" at the bottom of a day and choose a session or a personal event (options depend on your role). Trials are entered differently — see \"How to enter a trial\"." },
    { ja: "予定を直す・開く", en: "Open or edit",
      dja: "予定を1件押すと開きます。時間の変更・キャンセル・複製もそこからできます。ボタンが出ないものは、直せる人（予定を入れた人・担当者・管理者）に頼んでください。",
      den: "Tap an item to open it. Change the time, cancel or duplicate from there. If a button isn't shown, ask whoever added it, the trainer in charge or an admin." },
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
  { id: "other", ja: "自分の報酬・困ったとき", en: "Your pay, and when you're stuck", steps: [
    { ja: "自分の報酬を見る", en: "See your pay",
      dja: "「歩合」で、月ごとの自分の報酬が1回ずつ見られます。数えるのは「完了」にしたレッスンだけです。ほかの人の分は見えません。",
      den: "Commission shows your pay for each month, session by session. Only sessions marked done count. You can't see other people's.",
      href: "/commissions", link: "歩合へ", linkEn: "Commission" },
    { ja: "料金・キャンセルの決まりを調べる", en: "Look up prices and rules",
      dja: "「ビジョン・ルール」に全部書いてあります。探すのが面倒なときは「アシスタント」に、話し言葉で聞いてください（例：出張の2名はいくら？）。",
      den: "Everything is in Vision & rules. Or just ask the Assistant in your own words (e.g. \"How much is an on-site session for two?\").",
      href: "/assistant", link: "アシスタントへ", linkEn: "Assistant" },
    { ja: "だれに聞けばいいか", en: "Who to ask",
      dja: "日本語のお客様・予約・回数券はあいみさん、英語のお客様とグローバルチームはサム、お金とポータルの不具合は尚樹さん。",
      den: "Japanese clients, bookings and passes: Aimi. English-speaking clients and the Global Team: Sam. Money and portal problems: Naoki.",
      href: "/org", link: "組織図へ", linkEn: "Organization" },
  ] },
];

/** 「体験レッスンを追加」の欄（/guide/trial）。欄の並びは lessons/trial/trial-lessons-client.tsx の TrialForm と同じ */
export const TRIAL_FIELDS: { ja: string; en: string; must?: boolean; dja: string; den: string }[] = [
  { ja: "顧客", en: "Client", must: true, dja: "名前で探して選ぶ。いなければ、すぐ下の「＋ リストにいない新しいお客様を登録する」で、本名と、電話かメールを入れる。", den: "Search and choose. If they're not listed, use \"+ Register a new client\" just below: real name plus a phone number or email." },
  { ja: "一緒に受ける方（2名のとき）", en: "Second person (for 2-person trials)", dja: "2名で受けるときだけ。もう1人も顧客として登録して選ぶ。選ぶと、料金も2名の金額になります。", den: "Only for 2-person trials. Register and choose the second person too. The price then becomes the 2-person price." },
  { ja: "営業担当者", en: "Sales", must: true, dja: "そのお客様とやりとりをした人。", den: "Whoever has been talking with this client." },
  { ja: "トレーニング担当者", en: "Trainer", dja: "当日に教える人。まだなら「未定」のままでよい。決まったら直す。", den: "Who will coach on the day. Leave \"Not decided\" if unknown and update it later." },
  { ja: "予定日時", en: "Date & time", must: true, dja: "始まる日時。体験は60分です。", den: "Start time. A trial is 60 minutes." },
  { ja: "実施形態", en: "Where", dja: "店舗・出張・オンラインのどれか。**ここを間違えると料金が変わる**ので、必ず確かめる。", den: "Studio, on-site or online. **The price depends on this**, so double-check it." },
  { ja: "場所", en: "Place", dja: "店舗なら店を選ぶ。出張なら訪問先の住所や施設名を書く。", den: "For a studio, choose it. For on-site, write the address or building." },
  { ja: "備考", en: "Notes", dja: "目的・体の状態・気をつけること。分かっていることだけでよい。担当する人がレッスンの前に読みます。", den: "Goals, condition, anything to watch for — just what you know. The trainer reads it before the session." },
];

/** 体験を入れたあとにすること（/guide/trial） */
export const TRIAL_AFTER: Step[] = [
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
];

/** 番号つきの手順 */
export function StepList({ steps, en }: { steps: Step[]; en: boolean }) {
  return (
    <ol className="divide-y divide-[var(--portal-line)]">
      {steps.map((st, i) => (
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
  );
}

/** 体験の欄の説明（** で囲んだ所は太字） */
export function FieldList({ en, title }: { en: boolean; title: string }) {
  return (
    <SectionBox title={title}>
      <dl className="divide-y divide-[var(--portal-line)]">
        {TRIAL_FIELDS.map((f) => (
          <div key={f.ja} className="px-3 py-2.5 sm:flex sm:gap-3">
            <dt className="text-sm font-bold text-gray-900 sm:w-44 sm:flex-shrink-0">
              {en ? f.en : f.ja}
              {f.must && <span className="ml-1.5 align-middle text-[10px] font-bold text-white bg-red-600 px-1.5 py-0.5">{en ? "Required" : "必須"}</span>}
            </dt>
            <dd className="text-xs text-gray-600 leading-relaxed mt-1 sm:mt-0.5">
              {(en ? f.den : f.dja).split("**").map((x, i) => (i % 2 ? <b key={i} className="text-gray-900">{x}</b> : x))}
            </dd>
          </div>
        ))}
      </dl>
    </SectionBox>
  );
}
