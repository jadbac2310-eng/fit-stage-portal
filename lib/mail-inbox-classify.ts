/**
 * メールの受信箱（/mail-inbox。2026-12-13）の「見分け」の決まり。
 *
 * ここは計算だけ（ネットにも DB にもつながない・ほかのファイルを読み込まない）。
 * テストは tests/mail-inbox-classify.test.mjs（`npm test`）。決まりを変えたら、テストと AGENTS.md の
 * 「メールの受信箱」の節も直す。
 *
 * だれに何を見せるか：
 *   代表・管理者 … 全部のスレッド
 *   スタッフ     … ①人が書いた英語のメール ②トレーナーの応募 のスレッドだけ（staffVisible）
 * 迷うものは「見せない」に倒す。
 */

/** 1通の種類。outgoing＝こちらが送った／recruit_form＝HPの応募フォームの通知／hp_form＝HPのほかのフォームの通知（お客様の個人情報）／auto＝自動のお知らせ／human＝人が書いたメール */
export type MailKind = "outgoing" | "recruit_form" | "hp_form" | "auto" | "human";

/** 自動のお知らせかどうかを見るためのヘッダー */
export interface MailAutoHeaders {
  /** List-Unsubscribe がある */
  listUnsubscribe?: boolean;
  /** List-Id がある */
  listId?: boolean;
  /** Precedence の値（bulk・list・junk など） */
  precedence?: string;
  /** Auto-Submitted の値（no 以外なら自動） */
  autoSubmitted?: string;
  /** Feedback-ID がある（一斉配信の仕組みが付ける印。人が1通ずつ書くメールには付かない） */
  feedbackId?: boolean;
  /** X-Autoreply・X-Autorespond がある（自動返信） */
  autoReply?: boolean;
}

/** 見分けに使う、1通の事実 */
export interface MailFacts {
  /** こちらが送ったメール（送信済み、または差出人がこちらのアドレス） */
  outgoing: boolean;
  fromAddress: string;
  subject: string;
  /** 本文（文字だけ） */
  text: string;
  headers?: MailAutoHeaders;
  /** 添付のファイル名 */
  attachmentNames?: string[];
}

export interface MailClass {
  kind: MailKind;
  /** 件名と本文に日本語の文字がほとんど無い（人が書いたメールのときだけ意味がある） */
  english: boolean;
  /** トレーナーの応募と分かる */
  recruit: boolean;
}

// ─── 自動のお知らせ ───────────────────────────────────

/** 差出人の @ より前に、この言葉があれば自動（noreply-xxx・xxx.notification のような形も拾う） */
const AUTO_LOCAL_ANYWHERE = /no[._-]?reply|do[._-]?not[._-]?reply|notification|mailer[._-]?daemon|postmaster/i;
/** 差出人の @ より前を . _ + - で区切った1語がこれなら自動 */
const AUTO_LOCAL_WORDS = new Set([
  "notify", "notice", "bounce", "bounces", "alert", "alerts", "newsletter", "news", "billing", "invoice", "invoices",
  "receipt", "receipts", "payments", "security", "automated", "auto", "system", "update", "updates", "digest",
  "marketing", "promo", "promotions", "announce", "announcement", "announcements", "mailer", "daemon", "robot", "bot",
  "account", "accounts", "verify", "verification", "welcome",
]);

/** サービスからの知らせしか来ないドメイン（ここの人が自分で書いたメールでも、スタッフには見せない側に倒す） */
const SERVICE_DOMAINS = [
  "formspree.io", "google.com", "youtube.com", "vercel.com", "github.com", "supabase.com", "supabase.io",
  "stripe.com", "squareup.com", "paypal.com", "paypal.co.jp", "line.me", "linecorp.com", "linebiz.com", "lycorp.co.jp",
  "facebookmail.com", "instagram.com", "meta.com", "amazon.com", "amazon.co.jp", "apple.com", "microsoft.com",
  "openai.com", "anthropic.com", "indeed.com", "freee.co.jp", "improvmx.com", "zoom.us", "canva.com", "slack.com",
  "linkedin.com", "x.com", "twitter.com", "tiktok.com",
];

function splitAddress(address: string): { local: string; domain: string } {
  const a = (address ?? "").trim().toLowerCase();
  const at = a.lastIndexOf("@");
  if (at < 0) return { local: a, domain: "" };
  return { local: a.slice(0, at), domain: a.slice(at + 1) };
}

function domainIs(domain: string, base: string): boolean {
  return domain === base || domain.endsWith("." + base);
}

/** 差出人のアドレスが、自動の送信元に見えるか */
export function isAutoSender(address: string): boolean {
  const { local, domain } = splitAddress(address);
  if (!local || !domain) return true; // 差出人が読めないメールは、人のメールとして扱わない
  if (AUTO_LOCAL_ANYWHERE.test(local)) return true;
  if (local.split(/[._+-]/).some((w) => AUTO_LOCAL_WORDS.has(w))) return true;
  return SERVICE_DOMAINS.some((d) => domainIs(domain, d));
}

/** ヘッダーが、自動のお知らせ・一斉配信の印を持つか */
export function hasAutoHeaders(h: MailAutoHeaders | undefined): boolean {
  if (!h) return false;
  if (h.listUnsubscribe || h.listId || h.feedbackId || h.autoReply) return true;
  if (h.precedence && /\b(bulk|list|junk|auto[_-]?reply)\b/i.test(h.precedence)) return true;
  if (h.autoSubmitted && h.autoSubmitted.trim() !== "" && !/^no\b/i.test(h.autoSubmitted.trim())) return true;
  return false;
}

/**
 * 転送サービスが転送のときに付ける Feedback-ID か（2026-12-21）。
 * info@fitstage.jp は ImprovMX で Gmail に転送していて、ImprovMX は人のメールにも
 * 「Feedback-ID: forward-…:cust-fitstage.jp:orig-gmail.com:improvmx」を付ける。
 * これを一斉配信の印と見ていたため、英語の応募者（アンディさん）のメールが「自動のお知らせ」になり、スタッフに見えなかった。
 */
export function isForwarderFeedbackId(value: string): boolean {
  const v = (value ?? "").replace(/\s+/g, "").toLowerCase();
  return v.startsWith("forward-") || v.endsWith(":improvmx");
}

/** 自動のお知らせ（各サービスの通知・請求・セキュリティの知らせ・メルマガ・自動返信） */
export function isAutoMail(facts: Pick<MailFacts, "fromAddress" | "headers">): boolean {
  return isAutoSender(facts.fromAddress) || hasAutoHeaders(facts.headers);
}

// ─── HP のフォームの通知 ──────────────────────────────

/**
 * HP（fitstage.jp）のフォームが Formspree 経由で送る通知の件名（HP の各フォームの隠し項目 `_subject`）。
 *   応募 … 【トレーナー応募（業務委託）】…／【英語トレーナー応募】…／【英語トレーナー応募・英語フォーム】…
 *   お客様 … 【体験レッスン予約】…／【入会お申し込み…】…／【確認事項への同意】…
 * お問い合わせフォームは件名を決めていない（Formspree の既定の件名）ので、差出人が Formspree なら「お客様のフォーム」に入れる。
 * HP の `_subject` を変えたら、ここも直す。
 */
const RECRUIT_FORM_SUBJECT = /【[^】]*トレーナー応募[^】]*】/;
const CUSTOMER_FORM_SUBJECT = /【(体験レッスン予約|入会お申し込み|確認事項への同意)[^】]*】/;

function isFormspree(address: string): boolean {
  const { domain } = splitAddress(address);
  return domainIs(domain, "formspree.io") || domainIs(domain, "formspree.com");
}

/** HP のフォームの通知か。recruit＝応募フォーム／customer＝お客様のフォーム（体験予約・入会・同意・お問い合わせ）／null＝フォームの通知ではない */
export function hpFormKind(facts: Pick<MailFacts, "fromAddress" | "subject" | "headers">): "recruit" | "customer" | null {
  const subject = (facts.subject ?? "").trim();
  const formspree = isFormspree(facts.fromAddress);
  // フォームの通知は「自動の送信元から届く」か「件名が印で始まる（Re: が付いていない）」もの。
  // お客様や応募者の返信（Re: 【…】）は、人のメールとして下で見分ける。
  const fromForm = formspree || isAutoMail(facts) || subject.startsWith("【");
  if (!fromForm) return null;
  if (CUSTOMER_FORM_SUBJECT.test(subject)) return "customer";
  if (RECRUIT_FORM_SUBJECT.test(subject)) return "recruit";
  return formspree ? "customer" : null;
}

// ─── 英語のメール ─────────────────────────────────────

/**
 * 引用（前のメールの写し）を落とす。
 * 英語のお客様が、こちらの日本語の返信を引用して返してきたときに、引用の日本語で「英語ではない」とならないように。
 */
export function stripQuotedText(text: string): string {
  const lines = (text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const s = line.trim();
    // ここから下は引用（Gmail・Apple Mail・Outlook の引用の書き出し）
    if (/^On .{5,200} wrote:$/i.test(s)) break;
    if (/^\d{4}年\d{1,2}月\d{1,2}日.{0,200}[:：]$/.test(s)) break;
    if (/^-{2,}\s*(Original Message|Forwarded message|元のメッセージ|転送されたメッセージ)\s*-{2,}$/i.test(s)) break;
    if (/^_{10,}$/.test(s)) break;
    if (/^(From|差出人|送信元)\s*[:：].+/i.test(s) && out.length > 0) break;
    if (s.startsWith(">") || s.startsWith("＞")) continue;
    out.push(line);
  }
  return out.join("\n");
}

const RE_URL = /\b(?:https?:\/\/|www\.)\S+/gi;
const RE_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const RE_LETTER = /\p{L}/gu;
const RE_LATIN = /\p{Script=Latin}/gu;

function count(re: RegExp, s: string): number {
  return (s.match(re) ?? []).length;
}

/** 件名と本文の、アルファベットの数と、それ以外の文字（日本語など）の数 */
export function letterCounts(subject: string, text: string): { latin: number; other: number } {
  const body = stripQuotedText(text ?? "").slice(0, 8000);
  const s = `${subject ?? ""}\n${body}`.replace(RE_URL, " ").replace(RE_EMAIL, " ");
  const letters = count(RE_LETTER, s);
  const latin = count(RE_LATIN, s);
  return { latin, other: Math.max(0, letters - latin) };
}

/**
 * 英語のメールか（件名と本文に、日本語の文字がほとんど無い）。
 * アルファベットが20字以上あって、それ以外の文字（かな・漢字・ハングルなど）が全体の5%以下（短いメールは2字まで）。
 * 日本語と英語が混ざったメールは「英語ではない」になる（＝スタッフには見せない）。
 */
export function isMostlyEnglish(subject: string, text: string): boolean {
  const { latin, other } = letterCounts(subject, text);
  if (latin < 20) return false;
  return other <= Math.max(2, Math.floor((latin + other) * 0.05));
}

// ─── トレーナーの応募 ─────────────────────────────────

const RECRUIT_EN = [
  /\b(resume|résumé|curriculum vitae|cover letter|job application|job opening|job posting|job offer|vacanc(?:y|ies)|recruit(?:ing|ment)?|hiring)\b/i,
  /\bCV\b/,
  /\b(?:my|attached|the) cv\b/i,
  /\b(?:apply|applying|applied|application)\b[\s\S]{0,80}\b(?:position|job|role|opening|trainer|coach|instructor)\b/i,
  /\b(?:position|job|role|opening)\b[\s\S]{0,40}\b(?:trainer|coach|instructor)\b/i,
  /\b(?:trainer|coach|instructor)\b[\s\S]{0,40}\b(?:position|job|role|opening)\b/i,
  /\bwork(?:ing)?\b[\s\S]{0,40}\bas an? (?:personal |fitness |freelance )?(?:trainer|coach|instructor)\b/i,
];
const RECRUIT_EN_SUBJECT = /\b(?<!membership )application\b/i;
const RECRUIT_JA_APPLY = /応募|志望/;
const RECRUIT_JA_CONTEXT = /求人|採用|募集|業務委託|履歴書|職務経歴|面接|トレーナーとして|トレーナー職|トレーナーに応募|インストラクターとして|働きたい|勤務/;
/** お客様が「応募」と書く場面（モニター・キャンペーンなど）。これがあれば応募としない＝スタッフに見せない側に倒す */
const RECRUIT_JA_NOT = /モニター|キャンペーン|抽選|プレゼント|懸賞/;
const RECRUIT_JA_STRONG = /履歴書|職務経歴書/;
const RECRUIT_FILE = /resume|résumé|(?:^|[^a-z])cv(?:[^a-z]|$)|curriculum|履歴書|職務経歴/i;

/** 人が書いたメールが、トレーナーの応募と分かるか（件名・本文のはじめ・添付のファイル名で見る） */
export function looksLikeApplication(facts: Pick<MailFacts, "subject" | "text" | "attachmentNames">): boolean {
  const subject = facts.subject ?? "";
  const body = stripQuotedText(facts.text ?? "").slice(0, 3000);
  const s = `${subject}\n${body}`;
  if (RECRUIT_FORM_SUBJECT.test(subject)) return true; // 応募フォームの通知への返信（Re: 【…トレーナー応募…】）
  if (RECRUIT_EN_SUBJECT.test(subject)) return true;
  if (RECRUIT_EN.some((re) => re.test(s))) return true;
  if (RECRUIT_JA_STRONG.test(s)) return true;
  if (RECRUIT_JA_APPLY.test(s) && RECRUIT_JA_CONTEXT.test(s) && !RECRUIT_JA_NOT.test(s)) return true;
  return (facts.attachmentNames ?? []).some((n) => RECRUIT_FILE.test(n));
}

// ─── 1通の見分け ──────────────────────────────────────

export function classifyMessage(facts: MailFacts): MailClass {
  if (facts.outgoing) return { kind: "outgoing", english: false, recruit: false };
  const form = hpFormKind(facts);
  if (form === "customer") return { kind: "hp_form", english: false, recruit: false };
  if (form === "recruit") return { kind: "recruit_form", english: false, recruit: true };
  if (isAutoMail(facts)) return { kind: "auto", english: false, recruit: false };
  return {
    kind: "human",
    english: isMostlyEnglish(facts.subject, facts.text),
    recruit: looksLikeApplication(facts),
  };
}

// ─── スレッドの見分け ─────────────────────────────────

export interface ThreadFlags {
  /** こちらから送っただけ（届いたメールが無い） */
  sentOnly: boolean;
  /** 人が書いたメールが入っている */
  people: boolean;
  /** 英語のメール（人が書いたメールがあり、その全部が英語） */
  english: boolean;
  /** トレーナーの応募（応募フォームの通知、または応募と分かる人のメールが入っている） */
  recruit: boolean;
  /** 自動のお知らせ・フォームの通知だけ（人のメールも応募フォームの通知も無い） */
  auto: boolean;
  /** HP のお客様のフォーム（体験予約・入会・同意・お問い合わせ）の通知が入っている */
  hpForm: boolean;
  /** 返信済み（届いたメールがあって、いちばん新しい1通がこちらのメール） */
  replied: boolean;
  /** スタッフ（管理者でない人）に見せてよい */
  staffVisible: boolean;
}

/**
 * スレッドの見分け。
 * スタッフに見せるのは、次の両方に当てはまるスレッドだけ：
 *   1. 届いたメールが、人のメールか応募フォームの通知だけ（自動のお知らせ・お客様のフォームの通知が1通も無い）
 *   2. 「英語のメール」か「トレーナーの応募」
 */
export function classifyThread(messages: Array<MailClass & { at: number }>): ThreadFlags {
  const incoming = messages.filter((m) => m.kind !== "outgoing");
  const sentOnly = incoming.length === 0;
  const humans = incoming.filter((m) => m.kind === "human");
  const hasRecruitForm = incoming.some((m) => m.kind === "recruit_form");
  const hpForm = incoming.some((m) => m.kind === "hp_form");
  const hasAuto = incoming.some((m) => m.kind === "auto");
  const people = humans.length > 0;
  const english = people && humans.every((m) => m.english);
  const recruit = hasRecruitForm || humans.some((m) => m.recruit);
  const auto = !sentOnly && !people && !hasRecruitForm;
  const latest = messages.reduce<(MailClass & { at: number }) | null>((a, m) => (!a || m.at >= a.at ? m : a), null);
  const replied = !sentOnly && latest?.kind === "outgoing";
  const clean = !sentOnly && !hpForm && !hasAuto;
  return { sentOnly, people, english, recruit, auto, hpForm, replied, staffVisible: clean && (english || recruit) };
}

// ─── 文字の整え ───────────────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** HTML だけのメールから、文字を取り出す（タグを落とす）。mailparser が文字にできなかったときの予備 */
export function htmlToPlainText(html: string): string {
  return (html ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|blockquote)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n) => safeCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function safeCodePoint(n: number): string {
  try {
    return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
}

/** 本文を画面用に整える（改行をそろえ、空行の連なりを詰め、長すぎるものは切る） */
export function tidyBody(text: string, max = 6000): { text: string; truncated: boolean } {
  const t = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t.length > max ? { text: t.slice(0, max), truncated: true } : { text: t, truncated: false };
}

/** 一覧に出す、本文の最初の1〜2行 */
export function snippetOf(text: string, max = 120): string {
  const s = stripQuotedText(text ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max) + "…" : s;
}

/** 件名の Re: Fwd: などを落とす（スレッドの番号が無いサーバーで、まとめるのに使う） */
export function baseSubject(subject: string): string {
  let s = (subject ?? "").trim();
  for (let i = 0; i < 10; i++) {
    const next = s.replace(/^(?:re|fwd?|fw|返信|転送)\s*[:：]\s*/i, "");
    if (next === s) break;
    s = next;
  }
  return s.trim();
}

/** アドレスを画面に出すときに伏せる（fi•••@gmail.com）。設定のアドレスを全部は出さないため */
export function maskAddress(address: string): string {
  const { local, domain } = splitAddress(address);
  if (!domain) return "•••";
  return `${local.slice(0, 2)}•••@${domain}`;
}
