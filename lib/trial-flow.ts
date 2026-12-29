// 体験までの流れ（2026-12-29 尚樹「どこから来たとしても一つにまとまって、その一連の流れで管理できるように」）。
// HP の体験予約フォーム・同意の記録・体験の画面の「追加」・新規のお客さま、どこから入った体験でも、
// 「目的・体の状態 → 同意 → 確定メール → お客さまの確認 →（当日）→ 結果」のどこまで済んだかを同じ形で出す。
// 計算だけ（DB・ネットにつながない）。読み込みは lib/trial-flow-load.ts。
import { looksLikeApplication } from "./trial-note";

export type FlowNext =
  | "result"        // 体験が終わった：契約結果を入れる
  | "sheet"         // 目的も同意もまだ：カウンセリングシートを送る（同意もこれ1つで済む）
  | "consent"       // 目的は聞いてある：同意のリンクを送る
  | "mail"          // 確定メールを送る
  | "remail"        // 日時を変えた：確定メールを送り直す
  | "tell"          // メールアドレスが無い：LINE・電話で日時を伝える
  | "wait_confirm"  // お客さまが「予約を確認しました」を押すのを待つ
  | "ready";        // 準備完了

export interface TrialFlowInput {
  id: string;
  customerId: string;
  customerName: string;
  scheduledAt: string;
  status: string;
  contracted: boolean | null;
  note?: string;
  createdById?: string;
  location?: string;
  deliveryMode?: string;
  trainerMemberName?: string;
  salesMemberName?: string;
  pairCustomerId?: string;
}

export interface TrialFlowRow {
  id: string;
  customerId: string;
  name: string;
  scheduledAt: string;
  place: string;
  deliveryMode: string;
  trainer: string;
  sales: string;
  /** HP の体験予約フォームから自動でできた体験 */
  fromForm: boolean;
  /** フォームの日時のまま（お客様の希望。確定メールを送るまでは決まっていないことがある） */
  wishOnly: boolean;
  english: boolean;
  hasEmail: boolean;
  /** 目的・体の状態が書いてある（フォームの申込内容か、カウンセリングシート） */
  intake: boolean;
  consent: boolean;
  mail: "sent" | "resend" | "none";
  mailAt?: string;
  confirmed: boolean;
  past: boolean;
  next: FlowNext;
  /** こちらがやること（赤） */
  ours: boolean;
}

export interface TrialFlowContext {
  now: number;
  /** これより前の体験は出さない（空なら14日前） */
  since?: number;
  customers: Record<string, { email?: string | null; english?: boolean }>;
  /** 同意の記録（顧客とつながっているもの・いないもの） */
  consents: { customerId?: string; fullName: string; counseling?: string | null }[];
  mailSent: Record<string, { at: string }>;
  /** 体験 id → いまの日時で確認ずみ／前の日時で確認していた */
  confirmed: Record<string, "now" | "stale">;
}

const norm = (s: string) => s.replace(/[\s　]/g, "");

/** 出す体験：取り消していない・結果がまだ入っていない・since（空なら14日前）より新しい */
export function isFlowTarget(t: TrialFlowInput, now: number, since: number = now - 14 * 86400_000): boolean {
  if (t.status === "cancelled") return false;
  if (t.contracted !== null) return false;
  return Date.parse(t.scheduledAt) >= since;
}

/** 日本時間の「YYYY-MM」 */
export function flowMonthKey(iso: string | number): string {
  const d = new Date((typeof iso === "number" ? iso : Date.parse(iso)) + 9 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 14日前が入っている月の1日 0:00（日本時間）。月ごとの数を月まるごとで出すため、ここから読む */
export function flowSince(now: number): number {
  const d = new Date(now - 14 * 86400_000 + 9 * 3600_000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 9 * 3600_000;
}

export interface TrialFlowMonth {
  /** YYYY-MM（日本時間） */
  key: string;
  /** これからの体験 */
  upcoming: number;
  /** 終わったのに契約結果が入っていない */
  waiting: number;
  /** 契約結果が入った（成約・見送り） */
  done: number;
  /** そのうち成約 */
  signed: number;
  /** そのうち見送り */
  lost: number;
  /** その月の体験の合計（取り消しは数えない） */
  total: number;
}

/** 結果が入った体験（月の帯の下に、たたんで出す） */
export interface TrialFlowDone {
  id: string;
  customerId: string;
  name: string;
  scheduledAt: string;
  place: string;
  trainer: string;
  signed: boolean;
}

/** 結果が入った体験（成約・見送り）。新しい順 */
export function buildFlowDone(trials: TrialFlowInput[]): TrialFlowDone[] {
  return trials
    .filter((t) => t.status !== "cancelled" && t.contracted !== null)
    .map((t) => ({
      id: t.id, customerId: t.customerId, name: t.customerName, scheduledAt: t.scheduledAt,
      place: t.location?.trim() || "", trainer: t.trainerMemberName ?? "", signed: t.contracted === true,
    }))
    .sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt));
}

/** 全部の月の合計 */
export function sumFlowMonths(months: TrialFlowMonth[]): Omit<TrialFlowMonth, "key"> {
  const z = { upcoming: 0, waiting: 0, done: 0, signed: 0, lost: 0, total: 0 };
  for (const m of months) { z.upcoming += m.upcoming; z.waiting += m.waiting; z.done += m.done; z.signed += m.signed; z.lost += m.lost; z.total += m.total; }
  return z;
}

/**
 * 月ごとの体験の数（2026-12-29 尚樹「12月体験予定1月体験予定とか全部分かるように」）。
 * 取り消した体験は数えない。今月は、体験が1件も無くても出す。
 */
export function buildFlowMonths(trials: TrialFlowInput[], now: number): TrialFlowMonth[] {
  const by = new Map<string, TrialFlowMonth>();
  const get = (key: string) => {
    let m = by.get(key);
    if (!m) { m = { key, upcoming: 0, waiting: 0, done: 0, signed: 0, lost: 0, total: 0 }; by.set(key, m); }
    return m;
  };
  get(flowMonthKey(now));
  for (const t of trials) {
    if (t.status === "cancelled") continue;
    const m = get(flowMonthKey(t.scheduledAt));
    m.total++;
    if (t.contracted !== null) { m.done++; if (t.contracted) m.signed++; else m.lost++; }
    else if (Date.parse(t.scheduledAt) + 3600_000 < now) m.waiting++;
    else m.upcoming++;
  }
  return [...by.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export function buildTrialFlowRows(trials: TrialFlowInput[], ctx: TrialFlowContext): TrialFlowRow[] {
  const linked = new Map<string, { counseling: boolean }>();
  const unlinkedNames = new Set<string>();
  for (const c of ctx.consents) {
    if (c.customerId) {
      const have = linked.get(c.customerId);
      linked.set(c.customerId, { counseling: !!have?.counseling || !!c.counseling?.trim() });
    } else {
      unlinkedNames.add(norm(c.fullName));
    }
  }
  return trials
    .filter((t) => isFlowTarget(t, ctx.now, ctx.since))
    .map((t): TrialFlowRow => {
      const cust = ctx.customers[t.customerId] ?? {};
      const hasEmail = !!cust.email?.trim();
      const link = linked.get(t.customerId);
      const consent = !!link || unlinkedNames.has(norm(t.customerName));
      const intake = looksLikeApplication(t.note) || !!link?.counseling;
      const sent = ctx.mailSent[t.id];
      const conf = ctx.confirmed[t.id];
      const mail: TrialFlowRow["mail"] = !sent ? "none" : conf === "stale" ? "resend" : "sent";
      const confirmed = conf === "now";
      const past = Date.parse(t.scheduledAt) + 3600_000 < ctx.now;
      const fromForm = !t.createdById && looksLikeApplication(t.note);
      const next: FlowNext = past ? "result"
        : !consent ? (intake ? "consent" : "sheet")
        : confirmed ? "ready"
        : mail === "resend" ? "remail"
        : mail === "none" ? (hasEmail ? "mail" : "tell")
        : "wait_confirm";
      return {
        id: t.id, customerId: t.customerId, name: t.customerName, scheduledAt: t.scheduledAt,
        place: t.location?.trim() || "", deliveryMode: t.deliveryMode ?? "store",
        trainer: t.trainerMemberName ?? "", sales: t.salesMemberName ?? "",
        fromForm, wishOnly: fromForm && !sent && !confirmed,
        english: !!cust.english, hasEmail, intake, consent, mail, mailAt: sent?.at, confirmed, past, next,
        ours: next !== "ready" && next !== "wait_confirm",
      };
    })
    // 終わったのに結果が無い人 → 日時の近い順
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
}
