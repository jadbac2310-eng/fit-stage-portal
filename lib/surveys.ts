import crypto from "crypto";
import { createAdminClient } from "./supabase";
import { isMailConfigured, sendMail } from "./mailer";
import { portalUrl, hpNotifyTargets, notifyMembersByLine } from "./line-notify";
import { getMembers } from "./members";
import { getStores } from "./stores";
import { parseTrialNote } from "./trial-note";
import { storeForTrial, findStore, OWNER_NAME, FITSTAGE_TEL } from "./trial-confirm-mail";
import {
  cleanAnswers, isEmail, isLowScore, monthlySurveyDue, previousMonth, trialSurveyDue, wantsReferral,
  type StoreKey, type SurveyAnswers, type SurveyKind, type SurveyLang,
} from "./surveys-types";

/**
 * お客さまアンケート（2026-12-18 尚樹）。表は customer_surveys（supabase/migrations/20261218000005_customer_surveys.sql）。
 *
 * 作る・送る（/api/cron/line-reminders と /api/cron/daily-reminders から runSurveys を呼ぶ。何度呼んでも二重にならない）：
 *   - 体験：体験の当日の20時から、終わった体験ごとに1つ（lib/surveys-types.ts の trialSurveyDue）
 *   - 月1回：毎月1日の10時から、前の月に通常レッスンを受けた個人のお客様に1つ（法人のお客様は除く）
 *   - アンケートを止めたお客様（customers.survey_opt_out）には作らない
 *   - メールがあれば info@（店舗用のアカウント）から送る。無ければ「お客さまの声」の「LINE で送る」に出る
 * 止めるとき：Vercel の環境変数 CUSTOMER_SURVEY=off。
 * 低い点（満足度2以下）と「ご紹介したい方がいる」は、管理者と「お客さまの通知」を受ける人へ LINE（SURVEY_NOTIFY_MEMBER_IDS で宛先を指定できる）。
 */

export function surveysEnabled(): boolean {
  return (process.env.CUSTOMER_SURVEY ?? "").trim().toLowerCase() !== "off";
}

export interface SurveyRow {
  id: string;
  kind: SurveyKind;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  trialLessonId?: string;
  period?: string;
  trainerMemberId?: string;
  trainerName?: string;
  storeKey?: StoreKey;
  lang: SurveyLang;
  token: string;
  createdAt: string;
  sentAt?: string;
  sentVia?: "email" | "line";
  answeredAt?: string;
  answers?: SurveyAnswers;
  satisfaction?: number;
  nps?: number;
  trainerScore?: number;
  /** 体験の日時（体験のアンケートだけ） */
  trialAt?: string;
}

const SELECT =
  "id, kind, customer_id, trial_lesson_id, period, trainer_member_id, store_key, lang, token, created_at, sent_at, sent_via, answered_at, answers, satisfaction, nps, trainer_score, customers(full_name, email), trial_lessons(scheduled_at)";

type DbRow = {
  id: string; kind: SurveyKind; customer_id: string; trial_lesson_id: string | null; period: string | null;
  trainer_member_id: string | null; store_key: string | null; lang: SurveyLang; token: string; created_at: string;
  sent_at: string | null; sent_via: "email" | "line" | null; answered_at: string | null; answers: SurveyAnswers | null;
  satisfaction: number | null; nps: number | null; trainer_score: number | null;
  customers: { full_name: string | null; email: string | null } | null;
  trial_lessons: { scheduled_at: string | null } | null;
};

function fromDb(r: DbRow, trainerNames: Map<string, string>): SurveyRow {
  return {
    id: r.id,
    kind: r.kind,
    customerId: r.customer_id,
    customerName: (r.customers?.full_name ?? "").trim().replace(/[\s　]+/g, " "),
    customerEmail: r.customers?.email?.trim() || undefined,
    trialLessonId: r.trial_lesson_id ?? undefined,
    period: r.period ?? undefined,
    trainerMemberId: r.trainer_member_id ?? undefined,
    trainerName: r.trainer_member_id ? trainerNames.get(r.trainer_member_id) : undefined,
    storeKey: (r.store_key as StoreKey | null) ?? undefined,
    lang: r.lang === "en" ? "en" : "ja",
    token: r.token,
    createdAt: r.created_at,
    sentAt: r.sent_at ?? undefined,
    sentVia: r.sent_via ?? undefined,
    answeredAt: r.answered_at ?? undefined,
    answers: r.answers ?? undefined,
    satisfaction: r.satisfaction ?? undefined,
    nps: r.nps ?? undefined,
    trainerScore: r.trainer_score ?? undefined,
    trialAt: r.trial_lessons?.scheduled_at ?? undefined,
  };
}

async function trainerNameMap(): Promise<Map<string, string>> {
  const ms = await getMembers().catch(() => []);
  return new Map(ms.map((m) => [m.id, m.name]));
}

function newToken(): string {
  return crypto.randomBytes(16).toString("base64url");
}

export function surveyUrl(token: string): string {
  return portalUrl(`/survey?t=${encodeURIComponent(token)}`);
}

/** 表が無い（SQL をまだ流していない）ときのエラーか */
function isMissingTable(e: { code?: string; message?: string } | null): boolean {
  return !!e && (e.code === "42P01" || e.code === "PGRST205" || /customer_surveys/.test(e.message ?? ""));
}

// ---------------------------------------------------------------- 読む

export async function getSurveyByToken(token: string | undefined | null): Promise<SurveyRow | null> {
  const t = (token ?? "").trim();
  if (!t || t.length > 64) return null;
  const { data, error } = await createAdminClient().from("customer_surveys").select(SELECT).eq("token", t).maybeSingle();
  if (error || !data) return null;
  return fromDb(data as unknown as DbRow, await trainerNameMap());
}

export async function loadSurveys(opts: { sinceIso?: string } = {}): Promise<{ rows: SurveyRow[]; tableMissing: boolean }> {
  let q = createAdminClient().from("customer_surveys").select(SELECT).order("created_at", { ascending: false }).limit(1000);
  if (opts.sinceIso) q = q.gte("created_at", opts.sinceIso);
  const { data, error } = await q;
  if (error) {
    if (isMissingTable(error)) return { rows: [], tableMissing: true };
    throw new Error(`アンケートが読めませんでした: ${error.message}`);
  }
  const names = await trainerNameMap();
  return { rows: (data as unknown as DbRow[]).map((r) => fromDb(r, names)), tableMissing: false };
}

export async function loadOptedOutCustomers(): Promise<{ id: string; name: string }[]> {
  const { data } = await createAdminClient().from("customers").select("id, full_name").eq("survey_opt_out", true).order("full_name");
  return ((data ?? []) as { id: string; full_name: string | null }[]).map((c) => ({ id: c.id, name: (c.full_name ?? "").trim() }));
}

// ---------------------------------------------------------------- 書く

/** お客様の回答を保存する。もう答えてあれば何もしない（二重に答えられない） */
export async function saveSurveyAnswers(
  token: string, raw: Record<string, unknown>,
): Promise<{ ok: true; survey: SurveyRow; answers: SurveyAnswers } | { ok: false; reason: "invalid" | "answered" | "required" | "save" }> {
  const survey = await getSurveyByToken(token);
  if (!survey) return { ok: false, reason: "invalid" };
  if (survey.answeredAt) return { ok: false, reason: "answered" };
  const answers = cleanAnswers(survey.kind, raw);
  if (!answers) return { ok: false, reason: "required" };
  const num = (k: string) => (typeof answers[k] === "number" ? (answers[k] as number) : null);
  const { data, error } = await createAdminClient().from("customer_surveys")
    .update({
      answers, answered_at: new Date().toISOString(),
      satisfaction: num("satisfaction"), nps: num("nps"), trainer_score: num("trainer"),
    })
    .eq("id", survey.id).is("answered_at", null).select("id");
  if (error) return { ok: false, reason: "save" };
  if (!data || data.length === 0) return { ok: false, reason: "answered" };
  return { ok: true, survey, answers };
}

/** 低い点・ご紹介の希望を LINE で知らせる（回答のあとで呼ぶ） */
export async function notifySurveyAnswer(survey: SurveyRow, answers: SurveyAnswers): Promise<void> {
  const low = isLowScore(answers);
  const referral = wantsReferral(answers);
  if (!low && !referral) return;
  try {
    const members = await getMembers();
    const targets = hpNotifyTargets(members, "customer", "SURVEY_NOTIFY_MEMBER_IDS");
    if (targets.length === 0) return;
    const what = survey.kind === "trial" ? "体験のアンケート" : `月1回のアンケート（${survey.period ?? ""}）`;
    const lines = [
      low ? "⚠️ アンケートで低い点が届きました" : "🤝 アンケートで「ご紹介したい方がいる」と届きました",
      `${survey.customerName} 様｜${what}`,
      `満足度：${answers.satisfaction}／5`,
      survey.trainerName ? `担当：${survey.trainerName}` : null,
      typeof answers.comment === "string" ? `ひとこと：${answers.comment.slice(0, 120)}` : null,
      portalUrl("/voices"),
    ].filter(Boolean);
    await notifyMembersByLine(targets.map((m) => m.id), lines.join("\n"), members);
  } catch (e) {
    console.error("[surveys] LINE の知らせに失敗", e);
  }
}

/** お客様がリンクから「今後は受け取らない」を押した／スタッフが止めた・戻した */
export async function setSurveyOptOut(customerId: string, optOut: boolean): Promise<boolean> {
  const { error } = await createAdminClient().from("customers").update({ survey_opt_out: optOut }).eq("id", customerId);
  return !error;
}

export async function markSurveySentByLine(id: string): Promise<boolean> {
  const { error } = await createAdminClient().from("customer_surveys")
    .update({ sent_at: new Date().toISOString(), sent_via: "line" }).eq("id", id).is("sent_at", null);
  return !error;
}

/** 送らないことにした（LINE の一覧から消す）。答えのないものだけ消せる */
export async function deleteUnansweredSurvey(id: string): Promise<boolean> {
  const { error } = await createAdminClient().from("customer_surveys").delete().eq("id", id).is("answered_at", null);
  return !error;
}

// ---------------------------------------------------------------- 作る・送る

type CustomerLite = { id: string; full_name: string | null; email: string | null; survey_opt_out: boolean | null; english_price_from: string | null; customer_type: string | null };

async function loadCustomers(ids: string[]): Promise<Map<string, CustomerLite>> {
  if (ids.length === 0) return new Map();
  const { data } = await createAdminClient().from("customers")
    .select("id, full_name, email, survey_opt_out, english_price_from, customer_type").in("id", ids);
  return new Map(((data ?? []) as CustomerLite[]).map((c) => [c.id, c]));
}

function langOf(c: CustomerLite | undefined): SurveyLang {
  return c?.english_price_from ? "en" : "ja";
}

/** 体験のアンケートを作る（作った数） */
async function createTrialSurveys(now: Date): Promise<number> {
  const db = createAdminClient();
  const from = new Date(now.getTime() - 40 * 3600 * 1000).toISOString();
  const { data: trials, error } = await db.from("trial_lessons")
    .select("id, customer_id, trainer_member_id, scheduled_at, status, delivery_mode, store_id, location, note")
    .gte("scheduled_at", from).lte("scheduled_at", now.toISOString());
  if (error || !trials) return 0;
  const due = (trials as {
    id: string; customer_id: string | null; trainer_member_id: string | null; scheduled_at: string; status: string;
    delivery_mode: string | null; store_id: string | null; location: string | null; note: string | null;
  }[]).filter((t) => t.customer_id && t.status !== "cancelled" && trialSurveyDue(t.scheduled_at, now));
  if (due.length === 0) return 0;

  const { data: existing } = await db.from("customer_surveys").select("trial_lesson_id").eq("kind", "trial").in("trial_lesson_id", due.map((t) => t.id));
  const have = new Set(((existing ?? []) as { trial_lesson_id: string | null }[]).map((r) => r.trial_lesson_id));
  const todo = due.filter((t) => !have.has(t.id));
  if (todo.length === 0) return 0;

  const customers = await loadCustomers(todo.map((t) => t.customer_id!));
  const stores = await getStores().catch(() => []);
  let made = 0;
  for (const t of todo) {
    const c = customers.get(t.customer_id!);
    if (!c || c.survey_opt_out) continue;
    const wish = parseTrialNote(t.note ?? undefined).items.find((x) => x.label === "希望店舗")?.value;
    const store = storeForTrial(t.delivery_mode, stores.find((s) => s.id === t.store_id)?.name, wish, t.location);
    const { error: e } = await db.from("customer_surveys").insert({
      kind: "trial", customer_id: c.id, trial_lesson_id: t.id, trainer_member_id: t.trainer_member_id,
      store_key: store?.key ?? null, lang: langOf(c), token: newToken(),
    });
    if (!e) made++;
  }
  return made;
}

/** 月1回のアンケートを作る（作った数） */
async function createMonthlySurveys(now: Date): Promise<number> {
  const db = createAdminClient();
  const { period, fromIso, toIso } = previousMonth(now);
  const { data: lessons, error } = await db.from("lessons")
    .select("customer_id, trainer_member_id, store_id, scheduled_at")
    .eq("status", "completed").gte("scheduled_at", fromIso).lt("scheduled_at", toIso);
  if (error || !lessons) return 0;

  type Group = { trainers: Map<string, number>; lastStore: string | null; lastAt: string };
  const by = new Map<string, Group>();
  for (const l of lessons as { customer_id: string | null; trainer_member_id: string | null; store_id: string | null; scheduled_at: string }[]) {
    if (!l.customer_id) continue;
    const g: Group = by.get(l.customer_id) ?? { trainers: new Map(), lastStore: null, lastAt: "" };
    if (l.trainer_member_id) g.trainers.set(l.trainer_member_id, (g.trainers.get(l.trainer_member_id) ?? 0) + 1);
    if (l.scheduled_at > g.lastAt) { g.lastAt = l.scheduled_at; g.lastStore = l.store_id; }
    by.set(l.customer_id, g);
  }
  if (by.size === 0) return 0;

  const { data: existing } = await db.from("customer_surveys").select("customer_id").eq("kind", "monthly").eq("period", period);
  const have = new Set(((existing ?? []) as { customer_id: string }[]).map((r) => r.customer_id));
  const customers = await loadCustomers([...by.keys()].filter((id) => !have.has(id)));
  const stores = await getStores().catch(() => []);
  let made = 0;
  for (const [cid, g] of by) {
    if (have.has(cid)) continue;
    const c = customers.get(cid);
    if (!c || c.survey_opt_out || c.customer_type === "corporate") continue;
    const trainer = [...g.trainers.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const store = findStore(stores.find((s) => s.id === g.lastStore)?.name);
    const { error: e } = await db.from("customer_surveys").insert({
      kind: "monthly", customer_id: cid, period, trainer_member_id: trainer,
      store_key: store?.key ?? null, lang: langOf(c), token: newToken(),
    });
    if (!e) made++;
  }
  return made;
}

/** メールの文面（日本語／英語） */
export function buildSurveyMail(s: Pick<SurveyRow, "kind" | "customerName" | "lang" | "period" | "storeKey">, url: string): { subject: string; body: string } {
  const name = s.customerName || (s.lang === "en" ? "Customer" : "お客");
  if (s.lang === "en") {
    const what = s.kind === "trial" ? "your trial session today" : "your sessions last month";
    return {
      subject: s.kind === "trial" ? "[FIT STAGE] Thank you for your trial session (short survey)" : "[FIT STAGE] Monthly survey (about 2 minutes)",
      body: [
        `Dear ${name},`,
        "",
        `Thank you for ${what}.`,
        "We would be grateful if you could answer a short survey (about 2 minutes). Your answers help us improve our sessions.",
        "",
        url,
        "",
        "If you would rather not receive surveys, you can stop them from the same page.",
        "",
        "――――――――――",
        "FIT STAGE",
        `Tel: ${FITSTAGE_TEL}`,
        "Web: https://www.fitstage.jp/en/",
        "――――――――――",
      ].join("\n"),
    };
  }
  const intro = s.kind === "trial"
    ? ["本日は体験レッスンにお越しいただき、ありがとうございました。", "今後のレッスンをより良くするため、かんたんなアンケート（2分ほど）にご協力いただけますと幸いです。"]
    : ["いつも FIT STAGE をご利用いただき、ありがとうございます。", `先月（${(s.period ?? "").replace(/^(\d{4})-0?(\d{1,2})$/, "$2月")}）のレッスンについて、かんたんなアンケート（2分ほど）にご協力いただけますと幸いです。`];
  return {
    subject: s.kind === "trial" ? "【FIT STAGE】体験レッスンのアンケートのお願い（2分ほど）" : "【FIT STAGE】月に1度のアンケートのお願い（2分ほど）",
    body: [
      `${name} 様`,
      "",
      ...intro,
      "",
      "▼ アンケートに答える",
      url,
      "",
      "※アンケートが不要な方は、同じページから今後の送付を止められます。",
      "",
      "――――――――――",
      "FIT STAGE",
      `代表：${OWNER_NAME}`,
      `TEL：${FITSTAGE_TEL}`,
      "Web：https://www.fitstage.jp/",
      "――――――――――",
    ].join("\n"),
  };
}

/** LINE・WhatsApp で送るときの文（スタッフがコピーする） */
export function buildSurveyChatText(s: Pick<SurveyRow, "kind" | "customerName" | "lang">, url: string): string {
  if (s.lang === "en") {
    return s.kind === "trial"
      ? `Thank you for your trial session today! Could you answer a short survey (about 2 minutes)? It helps us improve.\n${url}`
      : `Thank you for training with FIT STAGE! Could you answer our short monthly survey (about 2 minutes)?\n${url}`;
  }
  return s.kind === "trial"
    ? `${s.customerName ? `${s.customerName}様、` : ""}本日は体験レッスンにお越しいただき、ありがとうございました！\nよろしければ、かんたんなアンケート（2分ほど）にご協力ください。\n${url}`
    : `${s.customerName ? `${s.customerName}様、` : ""}いつもありがとうございます。\n先月のレッスンについて、かんたんなアンケート（2分ほど）にご協力いただけますと嬉しいです。\n${url}`;
}

/** まだ送っていないアンケートのうち、メールがあるものを送る（送った数） */
async function sendPendingMails(): Promise<{ sent: number; failed: number }> {
  if (!isMailConfigured("store")) return { sent: 0, failed: 0 };
  const since = new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await createAdminClient().from("customer_surveys").select(SELECT)
    .is("sent_at", null).is("answered_at", null).gte("created_at", since).limit(50);
  if (error || !data) return { sent: 0, failed: 0 };
  const names = await trainerNameMap();
  let sent = 0, failed = 0;
  for (const r of (data as unknown as DbRow[]).map((d) => fromDb(d, names))) {
    if (!isEmail(r.customerEmail)) continue; // メールが無い → LINE で送る一覧へ
    // 先に「送った」にしてから送る（同時に2回呼ばれても二重に送らない）
    const { data: claimed } = await createAdminClient().from("customer_surveys")
      .update({ sent_at: new Date().toISOString(), sent_via: "email" }).eq("id", r.id).is("sent_at", null).select("id");
    if (!claimed || claimed.length === 0) continue;
    const mail = buildSurveyMail(r, surveyUrl(r.token));
    const res = await sendMail({ to: r.customerEmail!, subject: mail.subject, text: mail.body, account: "store" });
    if (res.ok) { sent++; continue; }
    failed++;
    // 送れなかったら戻す（LINE で送る一覧に出る）
    await createAdminClient().from("customer_surveys").update({ sent_at: null, sent_via: null }).eq("id", r.id);
  }
  return { sent, failed };
}

/** cron から呼ぶ。何度呼んでも同じ（作るのも送るのも1回だけ） */
export async function runSurveys(now: Date = new Date()): Promise<{ trial: number; monthly: number; sent: number; failed: number } | { disabled: true }> {
  if (!surveysEnabled()) return { disabled: true };
  const trial = await createTrialSurveys(now).catch((e) => { console.error("[surveys] 体験", e); return 0; });
  const monthly = monthlySurveyDue(now)
    ? await createMonthlySurveys(now).catch((e) => { console.error("[surveys] 月1回", e); return 0; })
    : 0;
  const { sent, failed } = await sendPendingMails().catch((e) => { console.error("[surveys] 送信", e); return { sent: 0, failed: 0 }; });
  return { trial, monthly, sent, failed };
}
