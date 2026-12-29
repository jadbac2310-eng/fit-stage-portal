/**
 * 応募者・新規のお客さま（/pipeline。2026-12-17）の「計算だけ」の部分。
 *
 * ここはネットにも DB にもつながない（テストは tests/pipeline.test.mjs。`npm test`）。
 * import は相対パスだけ（tests/ から Next なしで読むため）。
 *
 * 決まり：
 *   - 同じ人は1行（鍵＝dedupe key）。応募者はメール、お客さまは LINE の userId かメールでまとめる。
 *   - 自動で決めるのは「事実」だけ（届いた日・最後のやりとり・連絡したか・面談の日時・状況）。
 *     手で直した所（*_manual・メモ・一覧から外した）は上書きしない。
 *   - 状況は前にしか進めない。手で選んだ状況も、連絡・面談の日時が進めば前へ進む（2026-12-23〜）。採用・見送りは手で決めるだけで、そこから自動では動かさない。
 */
import type { PipelineKind } from "./pipeline-types";

// ─── 鍵 ───────────────────────────────────────────────

const RE_EMAIL = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+$/;

/** メールアドレスをそろえる（小文字・前後の空白なし）。形がおかしければ空 */
export function normEmail(v: string | null | undefined): string {
  const s = (v ?? "").trim().replace(/^mailto:/i, "").toLowerCase();
  return RE_EMAIL.test(s) ? s : "";
}

export function emailKey(email: string): string {
  return `email:${normEmail(email)}`;
}

export function lineKey(account: string, userId: string): string {
  return `line:${account}:${userId}`;
}

export function manualKey(id: string): string {
  return `manual:${id}`;
}

// ─── HP のフォームの通知（Formspree）の本文 ─────────────

/** 応募フォームの項目名（HP の name 属性）。この名前の行だけを項目の始まりとして読む */
const FORM_KEYS = [
  "お名前", "メールアドレス", "電話番号", "年齢", "お住まいの地域", "在留資格", "在留資格の補足", "英語のレベル",
  "そのほかに話せる言語", "指導経験", "お持ちの資格", "活動できる曜日・時間帯", "希望する働き方", "お客様の持ち込み",
  "経歴_自己PR", "フォーム言語", "種別", "_subject",
];
const FORM_KEY_SET = new Set(FORM_KEYS);
const RE_KEY_LINE = /^\s*([^:：\n]{1,30}?)\s*[:：]\s*(.*)$/;

/**
 * Formspree の通知の本文から、項目を読む。
 * 「お名前: 山田」のように同じ行に書く形と、「お名前:」の次の行に値がある形の両方を読む。
 * 値は次の項目の行まで（複数行の自己PRもそのまま）。知らない項目名の行は、前の値の続きとして扱う。
 */
export function parseFormFields(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  let key: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (key !== null && !(key in out)) out[key] = buf.join("\n").trim();
  };
  for (const raw of (text ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const m = raw.match(RE_KEY_LINE);
    if (m && FORM_KEY_SET.has(m[1].trim())) {
      flush();
      key = m[1].trim();
      buf = m[2].trim() ? [m[2].trim()] : [];
      continue;
    }
    if (key !== null) buf.push(raw.trim());
  }
  flush();
  return out;
}

/** 自己PR の先頭にある「希望エリア：東京」「Applying for: Tokyo」「希望：全国の…」を読む */
export function wishAreaOf(text: string): string {
  for (const line of (text ?? "").split("\n")) {
    const s = line.trim();
    const m = s.match(/^(?:希望エリア|希望)\s*[:：]\s*(.+)$/) ?? s.match(/^Applying for\s*[:：]\s*(.+)$/i);
    if (m) return m[1].trim();
  }
  return "";
}

/** 自己PR から「最初の連絡の1行」を出す（希望エリア・在留資格・【…】の行は飛ばす） */
export function firstPlainLine(text: string, max = 120): string {
  for (const line of (text ?? "").split("\n")) {
    const s = line.trim();
    if (!s) continue;
    if (/^【.*】$/.test(s)) continue;
    if (/^(?:希望エリア|希望|在留資格|在留資格の補足|希望する働き方|お客様の持ち込み)\s*[:：]/.test(s)) continue;
    if (/^Applying for\s*[:：]/i.test(s)) continue;
    return s.length > max ? s.slice(0, max) + "…" : s;
  }
  return "";
}

/** 「在留資格: 留学（目安: 制限あり）」の行から、資格の名前だけ */
function statusFromLine(text: string): string {
  for (const line of (text ?? "").split("\n")) {
    const m = line.trim().match(/^在留資格\s*[:：]\s*(.+)$/);
    if (m) return m[1].replace(/（目安[^）]*）\s*$/, "").trim();
  }
  return "";
}

/** 地域・希望エリア・在留資格を1つの短い文にする（同じ言葉は1回だけ） */
export function joinArea(...parts: Array<string | undefined>): string {
  const seen: string[] = [];
  for (const p of parts) {
    const s = (p ?? "").trim();
    if (s && !seen.includes(s)) seen.push(s);
  }
  return seen.join("・").slice(0, 200);
}

export interface ApplicantInfo {
  name: string;
  email: string;
  phone: string;
  area: string;
  detail: string;
}

/** HP の応募フォームの通知（Formspree のメール）から、応募者の事実を出す */
export function applicantFromFormMail(text: string): ApplicantInfo {
  const f = parseFormFields(text);
  const pr = f["経歴_自己PR"] ?? "";
  return {
    name: (f["お名前"] ?? "").split("\n")[0].trim().slice(0, 100),
    email: normEmail((f["メールアドレス"] ?? "").split("\n")[0]),
    phone: (f["電話番号"] ?? "").split("\n")[0].trim().slice(0, 40),
    area: joinArea((f["お住まいの地域"] ?? "").split("\n")[0], wishAreaOf(pr), (f["在留資格"] ?? "").split("\n")[0]),
    detail: firstPlainLine(pr),
  };
}

/** HP の応募フォームから受け口（/api/recruit-webhook）に届いた中身から、応募者の事実を出す */
export function applicantFromWebhook(body: {
  full_name?: string; email?: string; phone_number?: string; area?: string; message?: string;
}): ApplicantInfo {
  const msg = body.message ?? "";
  return {
    name: (body.full_name ?? "").trim().slice(0, 100),
    email: normEmail(body.email),
    phone: (body.phone_number ?? "").trim().slice(0, 40),
    area: joinArea(body.area, wishAreaOf(msg), statusFromLine(msg)),
    detail: firstPlainLine(msg),
  };
}

/** HP のお問い合わせ（mail_messages の contact_form）の本文から、電話と1行を出す */
export function contactFormInfo(body: string, subject: string): { phone: string; detail: string } {
  const lines = (body ?? "").replace(/\r\n?/g, "\n").split("\n");
  let phone = "";
  let kind = "";
  let i = 0;
  for (; i < lines.length; i++) {
    const s = lines[i].trim();
    if (s === "") break; // 空行から下が本文
    const m = s.match(/^(種別|お名前|会社名|電話)\s*[:：]\s*(.*)$/);
    if (m?.[1] === "電話") phone = m[2].trim();
    if (m?.[1] === "種別") kind = m[2].trim();
  }
  const first = lines.slice(i).map((l) => l.trim()).find((l) => l !== "") ?? "";
  const detail = [kind, first.length > 100 ? first.slice(0, 100) + "…" : first].filter(Boolean).join("／") || (subject ?? "").trim();
  return { phone: phone.slice(0, 40), detail };
}

// ─── 名前と面談の予定 ───────────────────────────────────

const NAME_STOP = new Set(["instagram", "line", "mr", "ms", "mrs", "trainer", "さん", "様", "トレーナー"]);

function squash(s: string): string {
  return (s ?? "").toLowerCase().replace(/[\s\u3000]+/g, "");
}

/**
 * 名前を、予定の題と照らし合わせる言葉にする（2字以上）。
 * かっこ書き（「（Instagram）」など）は落とす。空白・中黒で区切る。
 * 空白の無い漢字だけの名前（「藤島秀伍」）は、先頭2字（名字の見込み）も足す。
 */
export function nameTokens(name: string): string[] {
  const clean = (name ?? "").replace(/[（(][^）)]*[）)]/g, " ");
  const parts = clean.split(/[\s\u3000・,，、.／/]+/).map(squash).filter((p) => p.length >= 2 && !NAME_STOP.has(p));
  const out = new Set(parts);
  const whole = squash(clean);
  if (whole.length >= 2 && !NAME_STOP.has(whole)) out.add(whole);
  for (const p of parts) {
    if (p.length >= 3 && /^[\u4e00-\u9fff々]+$/.test(p)) out.add(p.slice(0, 2));
  }
  return [...out];
}

/** 面談の予定の題か（「面談」「応募」「interview」が入っている） */
export function isInterviewTitle(title: string): boolean {
  return /面談|応募|interview/i.test(title ?? "");
}

export interface ScheduleEvent { title: string; startMs: number }

/**
 * ポータルのスケジュールから、その人の面談の日時を探す。
 * 題に「面談」か「応募」と、名前の言葉（2字以上）が入っている予定。
 * これからの予定があれば一番近いもの、無ければ応募のあとの一番新しい（過ぎた）もの。
 */
export function findInterview(name: string, events: ScheduleEvent[], now: number, firstAtMs?: number): number | undefined {
  const tokens = nameTokens(name);
  if (tokens.length === 0) return undefined;
  const hits = events.filter((e) => {
    if (!isInterviewTitle(e.title)) return false;
    const t = squash(e.title);
    return tokens.some((tok) => t.includes(tok));
  });
  const SOON = 2 * 3600_000; // 始まって2時間までは「これから」に入れる（面談の最中）
  const future = hits.filter((e) => e.startMs >= now - SOON).sort((a, b) => a.startMs - b.startMs);
  if (future.length > 0) return future[0].startMs;
  const past = hits
    .filter((e) => firstAtMs === undefined || e.startMs >= firstAtMs - 86400_000)
    .sort((a, b) => b.startMs - a.startMs);
  return past[0]?.startMs;
}

// ─── 連絡したか ─────────────────────────────────────────

/** こちらから送った時刻の中に、応募（最初の連絡）より後のものがあるか */
export function contactedAfter(outTimes: number[], firstAtMs: number | undefined): boolean {
  if (outTimes.length === 0) return false;
  if (firstAtMs === undefined) return true;
  return outTimes.some((t) => t > firstAtMs);
}

/**
 * 会社からの売り込み（営業）のメール・お問い合わせか（2026-12-18 尚樹「この渡部大地ってどこ？」＝集客代行の会社の営業が
 * HP のお問い合わせフォームから届き、新規のお客さまに入っていた）。
 * 12/18 までに届いたお問い合わせ11件で確かめた：「貴社・御社・貴店・貴ジム」と書いてくるのは全部営業（集客代行・AI検索対策・
 * ホームページ制作・アプリ開発・商品の卸）で、お客さまは書いていなかった。
 * 決まり：「貴社」などがあって売り込みの言葉が1つ以上、または「貴社」が無くても売り込みの言葉が3つ以上。
 * 「ご提案」はお客さまも使う（「ご提案いただけると」）ので入れていない。迷うものは営業としない（お客さまを取りこぼさないため）。
 */
const PITCH_WORDS = [
  "成果報酬", "完全成果", "見込み顧客", "見込顧客", "リード獲得", "集客支援", "集客代行", "営業支援", "マーケティング支援",
  "AI検索", "SEO", "MEO", "掲載料", "掲載ページ", "資料請求", "初期費用", "月額固定費", "無料診断", "診断ツール", "事例",
  "代理店", "広告運用", "業務提携", "卸売", "卸価格", "掛け率", "営業担当", "ホームページ制作", "サイト制作", "突然のご連絡失礼", "日程調整", "お打ち合わせ", "導入事例",
  "ホームページを拝見", "サイトを拝見", "試作", "開発を請け負",
];

/**
 * これが1つでもあれば営業（2026-12-18 尚樹「決まり文句も足しといて」）。
 * 「貴社」と書かない営業（チラシ制作・集客の手伝い）が抜けていたため。お客さまはまず書かない言い回しだけを入れる。
 */
const PITCH_PHRASES = [
  "今後のご案内が不要", "ご案内が不要な場合", "今後のご連絡は控え", "以後ご連絡いたしません", "配信停止",
  "ご依頼特典", "無料でお見積り", "無料でお見積もり", "支援先", "集客をお手伝い", "事業者様の集客", "事業者様向け",
];

export function isSalesPitch(text: string): boolean {
  const t = (text ?? "").replace(/\s+/g, "");
  if (PITCH_PHRASES.some((p) => t.includes(p))) return true;
  const hits = PITCH_WORDS.filter((w) => t.includes(w)).length;
  const kisha = /(貴社|御社|貴店|貴ジム)/.test(t);
  return (kisha && hits >= 1) || hits >= 3;
}

/** お客さまではないと分かっている会社のドメイン（取引先・営業のメール） */
export const LEAD_BLOCKED_DOMAINS = ["grantia.co.jp", "freeside.co.jp", "logical-design.co.jp", "fitstage.jp"];

export function isBlockedLeadAddress(email: string): boolean {
  const e = normEmail(email);
  const domain = e.slice(e.lastIndexOf("@") + 1);
  return !e || LEAD_BLOCKED_DOMAINS.some((d) => domain === d || domain.endsWith("." + d));
}

// ─── 状況 ───────────────────────────────────────────────

const ORDER: Record<PipelineKind, string[]> = {
  applicant: ["new", "contacted", "scheduled", "interviewed"],
  lead: ["new", "talking", "trial", "joined"],
};
/** 手で決めるだけの状況（ここから自動では動かさない） */
const TERMINAL: Record<PipelineKind, string[]> = {
  applicant: ["hired", "declined"],
  lead: ["declined"],
};

/** 応募者の、事実から決まる状況 */
export function autoApplicantStatus(f: { contacted: boolean; interviewAtMs?: number; now: number }): string {
  if (f.interviewAtMs !== undefined) return f.interviewAtMs > f.now ? "scheduled" : "interviewed";
  return f.contacted ? "contacted" : "new";
}

/** 新規のお客さまの、事実から決まる状況 */
export function autoLeadStatus(f: { replied: boolean; trial?: boolean; joined?: boolean }): string {
  if (f.joined) return "joined";
  if (f.trial) return "trial";
  return f.replied ? "talking" : "new";
}

/**
 * 状況を前にだけ進める。採用・見送りはそのまま。手で選んだ状況も前へは進む。
 * 後ろに戻すこともしない（自動の事実が消えても、前の状況のまま）。
 */
export function advanceStatus(kind: PipelineKind, current: string, auto: string, _statusManual: boolean): string {
  // 手で選んだ状況でも、連絡・面談の日時が進めば前へ進める（2026-12-23 サム「手で選ぶと自動で変わらない」）。止まるのは採用・見送りだけ。
  void _statusManual;
  // やりとり完了（お客さま）：体験の予約・入会が入ったときだけ先へ進む。ほかはそのまま（2026-12-29）
  if (kind === "lead" && current === "closed") return auto === "trial" || auto === "joined" ? auto : "closed";
  if (TERMINAL[kind].includes(current)) return current;
  // 面談が延期になった（日時をあとにずらした）ときは、「面談済み」から「面談予定」に戻す（2026-12-23 尚樹「もし面談が延期になったら？」）
  if (kind === "applicant" && current === "interviewed" && auto === "scheduled") return "scheduled";
  const order = ORDER[kind];
  const ci = order.indexOf(current);
  const ai = order.indexOf(auto);
  if (ai < 0) return current;
  return ai > ci ? auto : current;
}

// ─── 1行の取り込み（新しく入れる／事実だけ直す） ─────────

/** DB の1行（取り込みで見る列だけ） */
export interface StoredRow {
  id: string;
  kind: PipelineKind;
  source: string;
  dedupe_key: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  area: string | null;
  detail: string | null;
  first_at: string | null;
  last_in_at: string | null;
  last_out_at: string | null;
  contacted: boolean;
  contacted_manual: boolean | null;
  interview_at: string | null;
  interview_manual: boolean;
  status: string;
  status_manual: boolean;
  /** 担当（members.id）。空＝まだ分からない（2026-12-29〜） */
  owner_member_id?: string | null;
  /** 担当を手で決めた（自動で変えない） */
  owner_manual?: boolean;
  hidden: boolean;
  gmail_thread_ids: string[] | null;
}

/** 取り込みで分かった事実（分からないものは undefined） */
export interface EntryFacts {
  kind: PipelineKind;
  source: string;
  key: string;
  name?: string;
  email?: string;
  phone?: string;
  area?: string;
  detail?: string;
  firstAtMs?: number;
  lastInMs?: number;
  lastOutMs?: number;
  /** こちらから連絡した証拠がある（応募者＝連絡済み／お客さま＝返信済み） */
  contactedSeen?: boolean;
  /** スケジュールにあった面談の日時（応募者だけ） */
  interviewAtMs?: number;
  /** 体験の予約がある（お客さまだけ） */
  trial?: boolean;
  /** 入会している（お客さまだけ） */
  joined?: boolean;
  /** 会社からの売り込み（営業）。新しく入れるときは「外した行」にする（isSalesPitch） */
  pitch?: boolean;
  /** こちらから送ったメールの文で見抜いた担当（members.id） */
  ownerSeen?: string;
  threadIds?: string[];
}

const iso = (ms: number | undefined) => (ms === undefined || !Number.isFinite(ms) ? null : new Date(ms).toISOString());
const ms = (v: string | null | undefined) => {
  if (!v) return undefined;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? undefined : t;
};
const minMs = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
const maxMs = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));

function statusFor(kind: PipelineKind, contacted: boolean, interviewAtMs: number | undefined, f: EntryFacts, now: number): string {
  return kind === "applicant"
    ? autoApplicantStatus({ contacted, interviewAtMs, now })
    : autoLeadStatus({ replied: contacted, trial: f.trial, joined: f.joined });
}

/** まだ無い人の、新しい1行（DB の列の名前で） */
export function newRow(f: EntryFacts, now: number): Record<string, unknown> {
  const contacted = !!f.contactedSeen;
  const interviewAtMs = f.kind === "applicant" ? f.interviewAtMs : undefined;
  return {
    kind: f.kind,
    source: f.source,
    dedupe_key: f.key,
    name: f.name || null,
    email: f.email || null,
    phone: f.phone || null,
    area: f.area || null,
    detail: f.detail || null,
    first_at: iso(f.firstAtMs ?? f.lastInMs),
    last_in_at: iso(f.lastInMs),
    last_out_at: iso(f.lastOutMs),
    contacted,
    interview_at: iso(interviewAtMs),
    status: statusFor(f.kind, contacted, interviewAtMs, f, now),
    gmail_thread_ids: [...new Set(f.threadIds ?? [])],
    owner_member_id: f.ownerSeen ?? null,
    ...(f.pitch ? { hidden: true } : {}),
  };
}

/**
 * もうある1行に、事実だけを足す。変える所が無ければ null。
 * 手で直した所は上書きしない：名前・メール・電話・地域・1行は空のときだけ入れる／連絡は手で決めていなければ
 * 「前から済み」か「証拠がある」で済みにする（自動で未連絡に戻さない）／面談は手で入れていなければスケジュールの値／
 * 状況は前にだけ進める。
 */
export function patchRow(row: StoredRow, f: EntryFacts, now: number): Record<string, unknown> | null {
  const p: Record<string, unknown> = {};
  const fill = (col: "name" | "email" | "phone" | "area" | "detail", v: string | undefined) => {
    if (v && !(row[col] ?? "").trim()) p[col] = v;
  };
  fill("name", f.name);
  fill("email", f.email);
  fill("phone", f.phone);
  fill("area", f.area);
  fill("detail", f.detail);

  const first = minMs(ms(row.first_at), f.firstAtMs);
  if (first !== ms(row.first_at)) p.first_at = iso(first);
  const lastIn = maxMs(ms(row.last_in_at), f.lastInMs);
  if (lastIn !== ms(row.last_in_at)) p.last_in_at = iso(lastIn);
  const lastOut = maxMs(ms(row.last_out_at), f.lastOutMs);
  if (lastOut !== ms(row.last_out_at)) p.last_out_at = iso(lastOut);

  let contacted = row.contacted;
  if (row.contacted_manual === null || row.contacted_manual === undefined) {
    contacted = row.contacted || !!f.contactedSeen;
    if (contacted !== row.contacted) p.contacted = contacted;
  }

  let interviewMs = ms(row.interview_at);
  if (row.kind === "applicant" && !row.interview_manual && f.interviewAtMs !== undefined && f.interviewAtMs !== interviewMs) {
    interviewMs = f.interviewAtMs;
    p.interview_at = iso(interviewMs);
  }

  const auto = statusFor(row.kind, contacted, row.kind === "applicant" ? interviewMs : undefined, f, now);
  // 「やりとり完了」にした人から、そのあとまた届いたら「やりとり中」に戻す（見落とさないため。2026-12-29）
  const reopened = row.kind === "lead" && row.status === "closed"
    && lastIn !== undefined && lastIn !== ms(row.last_in_at) && lastIn > (lastOut ?? 0);
  if (reopened) p.status_manual = false;
  const next = advanceStatus(row.kind, reopened ? "talking" : row.status, auto, row.status_manual);
  if (next !== row.status) p.status = next;

  // 担当：メールで見抜いた人は、まだ空のときだけ入れる（手で決めた担当・ポータルで動いた人の担当を上書きしない）
  if (f.ownerSeen && !row.owner_member_id && !row.owner_manual) p.owner_member_id = f.ownerSeen;

  const threads = row.gmail_thread_ids ?? [];
  const add = (f.threadIds ?? []).filter((t) => !threads.includes(t));
  if (add.length > 0) p.gmail_thread_ids = [...threads, ...new Set(add)];

  return Object.keys(p).length > 0 ? p : null;
}

// ─── 次にやること（一覧で「どこまで進んでいるか」を一目で出す。2026-12-17 尚樹「どこまでやり取りが進んでるか一目で分かるように」） ───

/**
 * contact … まだ一度も連絡していない（こちらの番）
 * reply   … 相手から返事が来ている（こちらの番）
 * set_date… 連絡はしたが、面談の日時がまだ（応募者。こちらから日程を出す）
 * wait    … こちらから送って、相手の返事を待っている（days＝送ってから何日）
 * interview … 面談の日時が決まっている（at）
 * decide  … 面談が終わった。採用か見送りを決める（こちらの番）
 * trial   … 体験の予約が入っている（お客さま）
 * done    … 採用・入会・見送りで終わった
 */
export type NextStepCode = "contact" | "reply" | "set_date" | "wait" | "interview" | "decide" | "trial" | "done";

export interface NextStep {
  code: NextStepCode;
  /** こちらがやることか（赤で目立たせる） */
  ours: boolean;
  at?: string;
  days?: number;
}

const DAY = 86_400_000;

export function nextStep(
  e: { kind: PipelineKind; status: string; contacted: boolean; lastInAt?: string; lastOutAt?: string; interviewAt?: string },
  now: number,
): NextStep {
  if (TERMINAL[e.kind].includes(e.status) || (e.kind === "lead" && (e.status === "joined" || e.status === "closed")) || (e.kind === "applicant" && e.status === "hired")) {
    return { code: "done", ours: false };
  }
  const inMs = e.lastInAt ? Date.parse(e.lastInAt) : 0;
  const outMs = e.lastOutAt ? Date.parse(e.lastOutAt) : 0;
  const days = outMs ? Math.max(0, Math.floor((now - outMs) / DAY)) : undefined;

  if (e.kind === "applicant") {
    const ivMs = e.interviewAt ? Date.parse(e.interviewAt) : undefined;
    if (ivMs !== undefined && ivMs > now) return { code: "interview", ours: false, at: e.interviewAt };
    if (e.status === "interviewed" || (ivMs !== undefined && ivMs <= now)) return { code: "decide", ours: true };
    if (!e.contacted) return { code: "contact", ours: true };
    if (inMs && outMs && inMs > outMs) return { code: "reply", ours: true };
    if (outMs) return { code: "wait", ours: false, days };
    return { code: "set_date", ours: true };
  }

  if (e.status === "trial") return { code: "trial", ours: false };
  if (!e.contacted) return { code: "contact", ours: true };
  if (inMs && outMs && inMs > outMs) return { code: "reply", ours: true };
  return { code: "wait", ours: false, days };
}

/** 一覧の並び：こちらの番 → 面談・体験が近い順 → 返事待ち → 終わった人 */
export function nextStepRank(s: NextStep): number {
  if (s.ours) return 0;
  if (s.code === "interview" || s.code === "trial") return 1;
  if (s.code === "wait") return 2;
  return 3;
}

/** 進み具合の目盛り（いま何段目か／全部で何段か。見送りは -1） */
export function stageIndex(kind: PipelineKind, status: string): { index: number; total: number } {
  const steps = kind === "applicant" ? ["new", "contacted", "scheduled", "interviewed", "hired"] : ["new", "talking", "trial", "joined"];
  if (status === "declined" || status === "closed") return { index: -1, total: steps.length };
  return { index: Math.max(0, steps.indexOf(status)), total: steps.length };
}
