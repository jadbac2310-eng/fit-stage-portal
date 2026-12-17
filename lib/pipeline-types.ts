// 応募者・新規のお客さま（/pipeline。2026-12-17）の、画面に渡す形と表示の名前。
// 画面の部品からも読むので、DB・Gmail につなぐ処理は巻き込まない（相対パスの import もしない）。

export type PipelineKind = "applicant" | "lead";

/** 応募者の状況（DB の値）。new→contacted→scheduled→interviewed と自動で進む。hired・declined は手で決める */
export const APPLICANT_STATUSES = ["new", "contacted", "scheduled", "interviewed", "hired", "declined"] as const;
export type ApplicantStatus = (typeof APPLICANT_STATUSES)[number];

/** 新規のお客さまの状況（DB の値）。new→talking→trial→joined と自動で進む。declined は手で決める */
export const LEAD_STATUSES = ["new", "talking", "trial", "joined", "declined"] as const;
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
    declined: { ja: "見送り",       en: "Not this time" },
  },
};

/** 経路（DB の値 → 表示） */
export const SOURCE_LABELS: Record<string, { ja: string; en: string }> = {
  hp_form:      { ja: "HPのフォーム",       en: "Website form" },
  email:        { ja: "メール",             en: "Email" },
  line:         { ja: "LINE",               en: "LINE" },
  instagram:    { ja: "Instagram",          en: "Instagram" },
  manual:       { ja: "手入力",             en: "Added by hand" },
  line_store:   { ja: "店舗のLINE",         en: "Studio LINE" },
  line_onsite:  { ja: "出張のLINE",         en: "On-site LINE" },
  contact_form: { ja: "HPのお問い合わせ",   en: "Website contact form" },
};

/** 手で足すときに選べる経路（応募者） */
export const APPLICANT_MANUAL_SOURCES = ["instagram", "line", "email", "manual"] as const;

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
