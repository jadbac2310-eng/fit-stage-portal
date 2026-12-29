// 応募者・新規のお客さま（/pipeline。2026-12-17）の、画面に渡す形と表示の名前。
// 画面の部品からも読むので、DB・Gmail につなぐ処理は巻き込まない（相対パスの import もしない）。

export type PipelineKind = "applicant" | "lead";

/** 応募者の状況（DB の値）。new→contacted→scheduled→interviewed と自動で進む。hired・declined は手で決める */
export const APPLICANT_STATUSES = ["new", "contacted", "scheduled", "interviewed", "hired", "declined"] as const;
export type ApplicantStatus = (typeof APPLICANT_STATUSES)[number];

/**
 * 新規のお客さまの状況（DB の値）。new→talking→trial→joined と自動で進む。closed・declined は手で決める。
 * closed＝やりとり完了（質問に答えて終わった、など。2026-12-29 尚樹）。また届くと talking に戻り、体験・入会が入れば先へ進む。
 */
export const LEAD_STATUSES = ["new", "talking", "trial", "joined", "closed", "declined"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const STATUS_LABELS: Record<PipelineKind, Record<string, { ja: string; en: string }>> = {
  applicant: {
    new:         { ja: "新規",     en: "New" },
    contacted:   { ja: "連絡済み", en: "Contacted" },
    scheduled:   { ja: "日程決定", en: "Interview set" },
    interviewed: { ja: "面談済み", en: "Interviewed" },
    hired:       { ja: "採用",     en: "Hired" },
    declined:    { ja: "見送り",   en: "Not this time" },
  },
  lead: {
    new:      { ja: "新規",         en: "New" },
    talking:  { ja: "やりとり中",   en: "In touch" },
    trial:    { ja: "体験予約済み", en: "Trial booked" },
    joined:   { ja: "入会",         en: "Joined" },
    closed:   { ja: "やりとり完了", en: "Closed" },
    declined: { ja: "見送り",       en: "Not this time" },
  },
};

/** 経路（DB の値 → 表示） */
export const SOURCE_LABELS: Record<string, { ja: string; en: string }> = {
  hp_form:      { ja: "HPの応募フォーム",       en: "Website form" },
  email:        { ja: "FIT STAGE のメール",     en: "FIT STAGE email" },
  line:         { ja: "LINE",                   en: "LINE" },
  instagram:    { ja: "Instagram",              en: "Instagram" },
  threads:      { ja: "Threads",                en: "Threads" },
  whatsapp:     { ja: "WhatsApp",               en: "WhatsApp" },
  phone:        { ja: "電話",                   en: "Phone" },
  manual:       { ja: "紹介・その他",           en: "Referral / other" },
  line_store:   { ja: "店舗の公式LINE",         en: "Studio LINE" },
  line_onsite:  { ja: "出張の公式LINE",         en: "On-site LINE" },
  contact_form: { ja: "HPのお問い合わせ",       en: "Website contact form" },
};

/**
 * 経路の色（一覧でいちばん目立たせる。2026-12-18 尚樹「メールなのか出張の LINE なのか店舗の LINE なのかはっきり」）
 * LINE は緑（店舗＝塗り、出張＝濃い緑）、メールは濃紺、HPは金、Instagram は桃、Threads は黒。
 */
export const SOURCE_TONE: Record<string, string> = {
  line_store:   "bg-[#06C755] text-white border-[#06C755]",
  line_onsite:  "bg-emerald-900 text-white border-emerald-900",
  line:         "bg-[#06C755] text-white border-[#06C755]",
  email:        "bg-navy-900 text-white border-navy-900",
  contact_form: "bg-gold-500 text-white border-gold-500",
  hp_form:      "bg-gold-500 text-white border-gold-500",
  instagram:    "bg-pink-600 text-white border-pink-600",
  threads:      "bg-black text-white border-black",
  whatsapp:     "bg-[#128C7E] text-white border-[#128C7E]",
  phone:        "bg-white text-gray-800 border-gray-500",
  manual:       "bg-white text-gray-800 border-gray-500",
};

export function sourceTone(source: string): string {
  return SOURCE_TONE[source] ?? "bg-white text-gray-800 border-gray-500";
}

/** 手で足すときに選べる経路（応募者） */
export const APPLICANT_MANUAL_SOURCES = ["instagram", "threads", "whatsapp", "line", "email", "manual"] as const;

/** 手で足すときに選べる経路（新規のお客さま。Instagram・Threads の DM は自動で取り込めないので手で） */
export const LEAD_MANUAL_SOURCES = ["whatsapp", "instagram", "threads", "line_store", "line_onsite", "email", "phone", "manual"] as const;

/** 返信が自動で記録される経路（Gmail で読める）。ほかは「返信済み」を手で押す */
export function repliesTracked(source: string): boolean {
  return source === "email" || source === "contact_form" || source === "hp_form";
}

export function statusLabel(kind: PipelineKind, status: string, en: boolean): string {
  const l = STATUS_LABELS[kind][status];
  return l ? (en ? l.en : l.ja) : status;
}

export function sourceLabel(source: string, en: boolean): string {
  const l = SOURCE_LABELS[source];
  return l ? (en ? l.en : l.ja) : source;
}

export function isStatusOf(kind: PipelineKind, v: string): boolean {
  return (kind === "applicant" ? (APPLICANT_STATUSES as readonly string[]) : (LEAD_STATUSES as readonly string[])).includes(v);
}

/** 画面に渡す1行 */
export interface PipelineEntry {
  id: string;
  kind: PipelineKind;
  source: string;
  name: string;
  email?: string;
  phone?: string;
  area?: string;
  detail?: string;
  firstAt?: string;
  lastInAt?: string;
  lastOutAt?: string;
  contacted: boolean;
  /** 手で決めた（自動ではない） */
  contactedManual: boolean;
  interviewAt?: string;
  interviewManual: boolean;
  status: string;
  statusManual: boolean;
  memo?: string;
  hidden: boolean;
  /** 担当（members.id）。メールの文・ポータルで動いた人・手で決めた人 */
  ownerId?: string;
  /** 担当を手で決めた */
  ownerManual?: boolean;
  /** 担当がまだ分からない行の見込み（受付の担当。保存していない） */
  ownerGuessId?: string;
}

/** 画面を開いたときの取り込みの結果 */
export interface PipelineSyncReport {
  /** 表がまだ無い（SQL 未適用） */
  tableMissing: boolean;
  /** Gmail を読めなかった（理由の言葉。読めたときは undefined） */
  mailProblem?: string;
  /** 取り込みのどこかで失敗した（表は読めた） */
  failed?: boolean;
}
