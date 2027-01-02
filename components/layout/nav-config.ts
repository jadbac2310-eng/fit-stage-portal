import {
  LayoutDashboard,
  Bot,
  Database,
  BookOpen,
  Dumbbell,
  Ticket,
  CalendarDays,
  ShieldCheck,
  ClipboardCheck,
  PiggyBank,
  FileSignature,
  Building2,
  Search,
  TrendingUp,
  ListChecks,
  Sparkles,
  MoonStar,
  Hammer,
  Users,
  Receipt,
  Wallet,
  LineChart,
  Mail,
  Map,
  Send,
  MessageCircle,
  Inbox,
  UserPlus,
  UserCheck,
  Contact,
  MessageSquareHeart,
  Network,
  type LucideIcon,
} from "lucide-react";

export type NavNode = {
  label:      string;
  /** 英語の名前（英語に切り替えたとき） */
  en?:        string;
  href:       string;
  icon?:      LucideIcon;
  adminOnly?: boolean;
  /** 契約管理の一覧を見られる人（代表・サム・野口。lib/pipeline-access.ts の canSeeContractList）だけに出す */
  contractAccess?: boolean;
  /** 管理者でなくても、領収書を作れる人（lib/receipt-access.ts）には出す（2026-12-22 入金） */
  receiptAccess?: boolean;
  /** 外部サイト（別タブで開く。目次の選択中・パンくずには使わない） */
  external?:  boolean;
  /** 何がある画面か（ひとこと）。目次のマウスを乗せたときと「ポータルの地図」（/guide）に出す */
  desc?:      string;
  descEn?:    string;
  /** 目次・メニューには出さない（パンくず・選択中の判定にだけ使う）。2026-12-09 */
  hidden?:    boolean;
  /** パンくずで、この項目の上に出す項目（パスの上下とは別に決めたいとき） */
  parentHref?: string;
};

export type NavGroup = { title: string; /** 英語の見出し */ en?: string; /** 目次ではたたんで出す（2026-12-23「その他」） */ collapsed?: boolean; items: NavNode[] };

/** 目次・パンくずの名前（英語に切り替えているときは英語） */
export function navLabel(node: { label: string; en?: string }, lang: "ja" | "en"): string {
  return lang === "en" && node.en ? node.en : node.label;
}
export function navDesc(node: { desc?: string; descEn?: string }, lang: "ja" | "en"): string {
  return (lang === "en" && node.descEn ? node.descEn : node.desc) ?? "";
}
export function navGroupTitle(group: NavGroup, lang: "ja" | "en"): string {
  return lang === "en" && group.en ? group.en : group.title;
}

/**
 * 目次の並び（2026-11-12 に目的ごとのまとまりに整理）。
 * 前は16項目が1列に並んでいて、探しにくかった。よく使うものを上に、設定は下に。
 * 目次（sidebar.tsx）とダッシュボードの「メニュー」（menu-tiles.tsx）の両方がこれを使う。
 */
export const NAV_GROUPS: NavGroup[] = [
  // 2026-12-23 尚樹「左側のカテゴリーとかタブがめっちゃ多くなりすぎて、ようわからなくなってる」で、よく使うものだけを上に残し、
  // ときどき使うものは「その他」（たたんである）に入れた。画面そのものは消していない（URL も同じ）。
  { title: "毎日つかう", en: "Daily", items: [
    { label: "ダッシュボード", en: "Dashboard", href: "/dashboard",  icon: LayoutDashboard, desc: "最初の画面。今日の予定・完了にしていないレッスン・今月の自分", descEn: "Start screen: today's sessions, unfinished sessions, your month" },
    { label: "スケジュール", en: "Schedule",   href: "/schedule",    icon: CalendarDays, desc: "誰がいつレッスンするかのカレンダー", descEn: "Calendar of who trains when" },
    { label: "レッスン", en: "Lessons",       href: "/lessons",     icon: Dumbbell, desc: "通常レッスン・体験レッスンの追加と記録", descEn: "Add and record regular and trial sessions" },
    { label: "やること", en: "To-do",       href: "/tasks",       icon: ListChecks, desc: "自分と全体のやることリスト", descEn: "Your to-do list and the team's" },
    { label: "ポータルの使い方", en: "How to use the portal", href: "/guide", icon: Map, desc: "毎日すること・スケジュール・レッスン・お客様のことと、どこに何があるか。体験の入力の仕方もここから", descEn: "Daily tasks, schedule, sessions, customers, and where everything is. Also how to enter a trial" },
    { label: "体験の入力の仕方", en: "How to enter a trial", href: "/guide/trial", icon: Map, hidden: true, parentHref: "/guide", desc: "体験をどこから入れるか・欄の書き方・入れたあとにすること", descEn: "Where to enter a trial, how to fill it in, and what to do next" },
  ] },
  // 2026-12-17 尚樹「お客さんとトレーナーの応募を同じところに入れないで」で、お客さま／受信／トレーナー・採用に分けた
  { title: "お客さま", en: "Customers", items: [
    { label: "顧客", en: "Customers",           href: "/master/customers",    icon: Users, desc: "お客様ごとのページ。連絡先・回数券・入金・体験とレッスンを、そのページでまとめて見る・直す", descEn: "One page per customer: contact, passes, payments, trials and sessions, all in one place" },
    { label: "新規のお客さま", en: "New clients", href: "/leads", icon: UserPlus, desc: "LINE・メール・お問い合わせで話している、まだ顧客でない人。返信・体験・入会まで、どこまで進んだか", descEn: "People talking to us on LINE, email or the contact form who are not clients yet, and how far each has got" },
    { label: "お客様の記入", en: "Customer forms", href: "/intake", icon: ClipboardCheck, desc: "HPの体験予約・確認事項の同意・入会フォームから届いたものを、新しい順に1つで", descEn: "Trial bookings, consents and membership forms from the website, newest first" },
    { label: "お客様に送る", en: "Send to customer", href: "/send", icon: Send, desc: "体験の前（日程が決まっている人／まだの人）・入会のときに送るリンクと文面", descEn: "Links and messages to send before a trial (date decided / not yet) or when joining" },
    { label: "回数券", en: "Session passes",         href: "/plans",       icon: Ticket, desc: "回数券の販売と、残りの回数", descEn: "Session passes sold and sessions left" },
    { label: "入会申し込み", en: "Applications",   href: "/master/applications", icon: FileSignature, hidden: true, parentHref: "/intake", desc: "HPの入会フォームから届いた申込書", descEn: "Membership forms sent from the website" },
    { label: "同意の記録", en: "Consent records", href: "/master/consents",     icon: ClipboardCheck, hidden: true, parentHref: "/intake", desc: "届いた確認事項への同意。ここから体験レッスンを登録できる", descEn: "Consents received. You can register a trial from here" },
  ] },
  { title: "受信（LINE・メール）", en: "Inbox (LINE / email)", items: [
    { label: "公式LINEの受信", en: "LINE inbox", href: "/line-inbox", icon: MessageCircle, adminOnly: true, desc: "お客様用の公式LINE（店舗・出張）に届いたメッセージ" },
    { label: "メールの受信箱", en: "Mail inbox", href: "/mail-inbox", icon: Inbox, desc: "FIT STAGE に届いたメール（info@ 宛てなど）を読む。スタッフに出るのは、英語のメールとトレーナーの応募だけ", descEn: "Read emails sent to FIT STAGE (info@ etc.). Staff see English emails and trainer applications only" },
  ] },
  { title: "トレーナー・採用", en: "Trainers & hiring", items: [
    { label: "組織図", en: "Organization", href: "/org", icon: Network, desc: "代表・グローバルチーム（サム）・日本語チーム（野口）と、エリアごとのトレーナー", descEn: "The team at a glance: Global Team (Sam), Japanese Team (Aimi), and trainers by area" },
    { label: "トレーナー・スタッフ", en: "Trainers & staff", href: "/master/members", icon: Contact, desc: "いまいるトレーナー・スタッフの一覧（足す・直すのは管理者）", descEn: "Current trainers and staff (admins add and edit)" },
    { label: "トレーナー応募", en: "Trainer applicants", href: "/recruits", icon: UserCheck, desc: "トレーナーの応募者。連絡したか・面談の日程・採用まで、どこまで進んだか", descEn: "Trainer applicants: contacted or not, interview date, and how far each has got" },
    { label: "契約管理", en: "Contracts", href: "/master/contracts", icon: FileSignature, contractAccess: true, desc: "トレーナーごとの業務委託契約の状態・足りない情報・在留期間の満了日", descEn: "Each trainer's contract status, missing information and visa expiry" },
  ] },
  { title: "お金", en: "Money", items: [
    { label: "入金", en: "Payments",           href: "/admin/payments",  icon: Wallet,    adminOnly: true, receiptAccess: true, desc: "売上の入金が済んだかを確かめる。入金済みの行から領収書を作る", descEn: "Check payments. Make receipts from paid rows" },
    { label: "請求書", en: "Invoices",         href: "/invoices",        icon: Receipt,   adminOnly: true, desc: "お客様ごとの月の請求書を出す" },
    { label: "歩合", en: "Commission",           href: "/commissions",     icon: PiggyBank, desc: "トレーナーごとの歩合（報酬）と明細", descEn: "Trainer commission and statements" },
    { label: "経営の数字", en: "Business numbers",     href: "/admin/dashboard", icon: LineChart, adminOnly: true, desc: "全体の売上・支払い・利益" },
  ] },
  // ときどき使うもの（目次ではたたんで出す。中の画面を開いているときは開いた状態で出す）
  { title: "その他", en: "More", collapsed: true, items: [
    { label: "ビジョン・ルール", en: "Vision & rules", href: "/wiki",      icon: BookOpen, desc: "会社の考え方・ハンドブック・料金やキャンセルの決まり", descEn: "Company vision, handbook, prices and cancellation rules" },
    { label: "お客さまの声", en: "Customer feedback", href: "/voices", icon: MessageSquareHeart, desc: "体験のあと・月1回のアンケートの回答と点数。メールが無いお客様へ LINE で送るリストもここ", descEn: "Answers and scores from the trial and monthly surveys, plus the list to send by LINE" },
    { label: "ホテル営業", en: "Hotel sales",     href: "/sales",               icon: Building2, desc: "大阪・京都のホテルへの営業先の記録", descEn: "Hotel sales targets in Osaka and Kyoto" },
    { label: "単発の仕事", en: "One-off jobs",     href: "/side-jobs",       icon: Hammer,    adminOnly: true, desc: "マシン設置など、レッスン以外の仕事" },
    { label: "アシスタント", en: "Assistant",   href: "/assistant",   icon: Sparkles, desc: "ポータルのデータについて AI に聞ける", descEn: "Ask AI about the portal's data" },
    { label: "今日の一手", en: "Today's move",     href: "/fortune",     icon: MoonStar, desc: "今日の運気と、今日やることを1つ", descEn: "Today's luck and one thing to do today" },
    { label: "AI部署", en: "AI office",         href: "/ai-office",   icon: Bot,         adminOnly: true, desc: "案件ボードへの入口と、業務チェック・HP の報告" },
    { label: "AIメール担当", en: "AI mail",     href: "/ai-mail",     icon: Mail,        adminOnly: true, desc: "届いたメール・お問い合わせの AI の仕分け" },
    { label: "マスタ管理", en: "Master data",     href: "/master",      icon: Database, desc: "店舗・回数券の種類・担当者・レンタルジムなどの設定", descEn: "Settings: stores, pass types, staff, rental gyms" },
    { label: "SEO", en: "SEO",            href: "/seo",         icon: Search,      adminOnly: true, desc: "HPのページごとの検索順位とクリック" },
    { label: "管理者機能", en: "Admin",     href: "/admin",       icon: ShieldCheck, adminOnly: true, desc: "管理者向け（操作の記録など）" },
    { label: "米国株ポータル", en: "US stocks", href: "https://invest-portal-ten.vercel.app", icon: TrendingUp, adminOnly: true, external: true, desc: "代表個人用の別サイト" },
  ] },
];

/** 見せてよい項目だけにしたまとまり（空になったまとまりは出さない） */
export function visibleNavGroups(isAdmin: boolean, canContracts = false, canReceipt = false): NavGroup[] {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((n) => !n.hidden && (!n.adminOnly || isAdmin || (n.receiptAccess && canReceipt)) && (!n.contractAccess || canContracts)) }))
    .filter((g) => g.items.length > 0);
}

/** 全項目を1列にしたもの（パンくず・選択中の判定用） */
export const NAV_TREE: NavNode[] = NAV_GROUPS.flatMap((g) => g.items);

/**
 * 今いるページに当てはまる項目を、浅い順に返す。
 *
 * 「入会申し込み（/master/applications）」のように、別の項目（/master）の
 * 下にあるページも目次に出しているため、1ページに複数当てはまることがある。
 * 並び順ではなくパスの深さで並べ替えて、末尾がいちばん深い項目になるようにする。
 */
export function getAncestors(pathname: string): NavNode[] {
  const found = NAV_TREE
    .filter(
      (node) =>
        !node.external &&
        (pathname === node.href ||
        (node.href !== "/dashboard" && pathname.startsWith(node.href + "/"))),
    )
    .sort((a, b) => a.href.length - b.href.length);
  // 上に出す項目が決めてあれば、パスの上下ではなくそれを使う（同意の記録 → お客様の記入 ＞ 同意の記録）
  const last = found[found.length - 1];
  const parent = last?.parentHref ? NAV_TREE.find((n) => n.href === last.parentHref) : undefined;
  return parent ? [parent, last] : found;
}

/** 目次で選択中にする項目。いちばん深く当てはまるもの1つだけ */
export function getActiveHref(pathname: string): string | undefined {
  const ancestors = getAncestors(pathname);
  const last = ancestors[ancestors.length - 1];
  // 目次に出していない画面は、上の項目（お客様の記入など）を選択中にする
  return last?.hidden ? (last.parentHref ?? ancestors[ancestors.length - 2]?.href) : last?.href;
}
