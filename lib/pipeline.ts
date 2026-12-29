import { randomUUID } from "crypto";
import { createAdminClient, fetchAllRows } from "./supabase";
import { loadMailInbox, type InboxThread } from "./mail-inbox";
import { getInboxMessages } from "./line-inbox";
import { lineMessageTypeLabel } from "./line-inbox-types";
import { getWhatsappMessages } from "./whatsapp-inbox";
import { formatWaPhone, groupWaLeads, whatsappKey } from "./whatsapp-logic";
import { normPhone } from "./join-match";
import { getMembers } from "./members";
import { addPersonalEvent, updatePersonalEvent, deletePersonalEvent, getPersonalEvent } from "./personal-events";
import {
  applicantFromFormMail, applicantFromWebhook, autoApplicantStatus, autoLeadStatus, advanceStatus, contactFormInfo,
  contactedAfter, emailKey, findInterview, isBlockedLeadAddress, isSalesPitch, lineKey, manualKey, newRow, normEmail, patchRow,
  type EntryFacts, type ScheduleEvent, type StoredRow,
} from "./pipeline-logic";
import type { PipelineEntry, PipelineKind, PipelineSyncReport } from "./pipeline-types";

/**
 * 応募者・新規のお客さま（/pipeline。2026-12-17 尚樹）。
 *
 * 表 pipeline_entries に1人1行で残し、次のものから「随時」足していく（syncPipeline）：
 *   応募者   … HP の応募フォーム（/api/recruit-webhook がその場で1行入れる）／Gmail の応募フォームの通知（Formspree）／
 *              info@ への直接の応募メール（メールの受信箱の「トレーナーの応募」の見分け）
 *   お客さま … 公式LINE の受信（line_inbox_messages）／Gmail の人からのメール（応募・取引先を除く）／
 *              HP のお問い合わせ（mail_messages の contact_form）
 * 自動で決めるのは事実だけ（届いた日・最後のやりとり・連絡したか・面談の日時・状況）。計算は lib/pipeline-logic.ts。
 * 手で直した所は上書きしない。一覧から外した行（hidden）は、取り込み直しても外したまま。
 *
 * 取り込むのは、画面を開いたとき（60秒に1回まで）・「更新」・毎日の cron（app/api/cron/daily-reminders）。
 * Gmail は lib/mail-inbox.ts の読み込みを使う（直近14日・90秒持つ）。1度入った行は残るので、14日を過ぎても消えない。
 * 表がまだ無い・Gmail が読めないときも、画面は出す（理由を添える）。ログに個人の情報は出さない。
 */

import { detectOwnerFromMail, detectOwnerFromChat, detectOwnerFromInbound, type OwnerStaff } from "./pipeline-owner";
import { canEditPipeline, OWNER_ALIASES } from "./pipeline-access";
const TABLE = "pipeline_entries";
const SYNC_EVERY_MS = 60_000;
const LINE_DAYS = 60;
const CONTACT_FORM_DAYS = 60;

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|could not find the table/i.test(error.message ?? "");
}

const COLS = "id, kind, source, dedupe_key, name, email, phone, area, detail, first_at, last_in_at, last_out_at, contacted, contacted_manual, interview_at, interview_manual, status, status_manual, memo, hidden, gmail_thread_ids, owner_member_id, owner_manual";

type DbRow = StoredRow & { memo: string | null };

function toEntry(r: DbRow): PipelineEntry {
  return {
    id: r.id,
    kind: r.kind,
    source: r.source,
    name: r.name ?? "",
    email: r.email ?? undefined,
    phone: r.phone ?? undefined,
    area: r.area ?? undefined,
    detail: r.detail ?? undefined,
    firstAt: r.first_at ?? undefined,
    lastInAt: r.last_in_at ?? undefined,
    lastOutAt: r.last_out_at ?? undefined,
    contacted: r.contacted,
    contactedManual: r.contacted_manual !== null && r.contacted_manual !== undefined,
    interviewAt: r.interview_at ?? undefined,
    interviewManual: r.interview_manual,
    status: r.status,
    statusManual: r.status_manual,
    memo: r.memo ?? undefined,
    hidden: r.hidden,
    ownerId: r.owner_member_id ?? undefined,
    ownerManual: !!r.owner_manual,
  };
}

async function readAll(): Promise<{ rows: DbRow[]; missing: boolean }> {
  const db = createAdminClient();
  const { data, error } = await fetchAllRows<DbRow>((from, to) =>
    db.from(TABLE).select(COLS).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to),
  );
  if (error) {
    if (isMissingTable(error)) return { rows: [], missing: true };
    throw error;
  }
  return { rows: data ?? [], missing: false };
}

/** 一覧（新しい順）。includeHidden は管理者が「外した行も見る」のときだけ */
export async function loadPipeline(opts: { includeHidden?: boolean } = {}): Promise<{ entries: PipelineEntry[]; tableMissing: boolean }> {
  const { rows, missing } = await readAll();
  const entries = rows
    .filter((r) => opts.includeHidden || !r.hidden)
    .map(toEntry)
    .sort((a, b) => (b.firstAt ?? "").localeCompare(a.firstAt ?? ""));
  return { entries, tableMissing: missing };
}

// ─── 取り込み ───────────────────────────────────────────

interface MailIndex {
  /** 相手のアドレス → 届いた時刻 */
  inByAddr: Map<string, number[]>;
  /** 相手のアドレス → こちらから送った時刻 */
  outByAddr: Map<string, number[]>;
  /** 相手のアドレス → こちらのメールの文で見抜いた担当（いちばん新しいメール） */
  ownerByAddr: Map<string, { at: number; id: string }>;
}

function indexMail(threads: InboxThread[], staff: OwnerStaff[]): MailIndex {
  const inByAddr = new Map<string, number[]>();
  const outByAddr = new Map<string, number[]>();
  const ownerByAddr = new Map<string, { at: number; id: string }>();
  const push = (m: Map<string, number[]>, k: string, v: number) => {
    const a = m.get(k);
    if (a) a.push(v); else m.set(k, [v]);
  };
  for (const th of threads) {
    for (const m of th.messages) {
      const at = new Date(m.at).getTime();
      if (m.kind === "outgoing") {
        const who = staff.length > 0 ? detectOwnerFromMail(m.text ?? "", staff) : undefined;
        for (const a of th.recipients?.[m.id] ?? []) {
          const e = normEmail(a);
          if (!e) continue;
          push(outByAddr, e, at);
          if (who && at >= (ownerByAddr.get(e)?.at ?? 0)) ownerByAddr.set(e, { at, id: who });
        }
      } else if (m.kind === "human") {
        const e = normEmail(m.fromAddress);
        if (e) push(inByAddr, e, at);
      }
    }
  }
  return { inByAddr, outByAddr, ownerByAddr };
}

/** 同じ鍵の事実を1つにまとめる（届いた日は早いほう、最後のやりとりは遅いほう、文字は先に分かったほう） */
function mergeFacts(map: Map<string, EntryFacts>, f: EntryFacts): void {
  const have = map.get(f.key);
  if (!have) {
    map.set(f.key, { ...f, threadIds: [...(f.threadIds ?? [])] });
    return;
  }
  for (const k of ["name", "email", "phone", "area", "detail"] as const) if (!have[k] && f[k]) have[k] = f[k];
  if (f.firstAtMs !== undefined && (have.firstAtMs === undefined || f.firstAtMs < have.firstAtMs)) {
    have.firstAtMs = f.firstAtMs;
    if (f.detail) have.detail = f.detail; // 最初の連絡の1行を出す
  }
  if (f.lastInMs !== undefined && (have.lastInMs === undefined || f.lastInMs > have.lastInMs)) have.lastInMs = f.lastInMs;
  for (const t of f.threadIds ?? []) if (!have.threadIds!.includes(t)) have.threadIds!.push(t);
  if (f.pitch) have.pitch = true;
}

function clip(s: string | undefined, max: number): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max) + "…" : t;
}

/** Gmail から、応募者の事実 */
function applicantFactsFromMail(threads: InboxThread[], skip: Set<string>): EntryFacts[] {
  const out: EntryFacts[] = [];
  for (const th of threads) {
    if (!th.flags.recruit) continue;
    for (const m of th.messages) {
      const at = new Date(m.at).getTime();
      if (m.kind === "recruit_form") {
        const info = applicantFromFormMail(m.text);
        if (!info.email) continue; // メールが読めないと同じ人をまとめられない
        out.push({
          kind: "applicant", source: "hp_form", key: emailKey(info.email), name: info.name || undefined, email: info.email,
          phone: info.phone || undefined, area: info.area || undefined, detail: info.detail || clip(m.subject, 120) || undefined,
          firstAtMs: at, threadIds: [th.id],
        });
      } else if (m.kind === "human") {
        const email = normEmail(m.fromAddress);
        if (!email || skip.has(email)) continue;
        out.push({
          kind: "applicant", source: "email", key: emailKey(email), name: m.fromName && m.fromName !== m.fromAddress ? m.fromName : undefined,
          email, detail: clip(m.subject, 120) || clip(m.text, 120) || undefined, firstAtMs: at, lastInMs: at, threadIds: [th.id],
        });
      }
    }
  }
  return out;
}

/** Gmail から、新規のお客さまの事実（人からのメール。応募・取引先・スタッフ・こちらのアドレスは除く） */
function leadFactsFromMail(threads: InboxThread[], skip: Set<string>): EntryFacts[] {
  const out: EntryFacts[] = [];
  for (const th of threads) {
    if (!th.flags.people || th.flags.recruit) continue;
    for (const m of th.messages) {
      if (m.kind !== "human") continue;
      const email = normEmail(m.fromAddress);
      if (!email || skip.has(email) || isBlockedLeadAddress(email)) continue;
      const at = new Date(m.at).getTime();
      const line = clip(m.text, 100);
      out.push({
        kind: "lead", source: "email", key: emailKey(email), name: m.fromName && m.fromName !== m.fromAddress ? m.fromName : undefined,
        email, detail: [clip(m.subject, 60), line].filter(Boolean).join("／") || undefined, firstAtMs: at, lastInMs: at, threadIds: [th.id],
        pitch: isSalesPitch(`${m.subject ?? ""}\n${m.text ?? ""}`) || undefined,
      });
    }
  }
  return out;
}

type Sources = {
  threads: InboxThread[] | null;
  mailProblem?: string;
  line: Awaited<ReturnType<typeof getInboxMessages>>;
  contactForms: { from_address: string | null; from_name: string | null; subject: string | null; body_text: string | null; received_at: string; message_key: string }[];
  events: ScheduleEvent[];
  memberEmails: Set<string>;
  /** メールの文から担当を見抜くときの候補（管理者と受付の担当） */
  staff: OwnerStaff[];
  customers: { id: string; email: string; status: string }[];
  whatsapp: Awaited<ReturnType<typeof getWhatsappMessages>>;
  /** 電話番号のある顧客（WhatsApp の人を番号で顧客とつなぐ） */
  customerPhones: { id: string; phone: string; status: string }[];
};

async function safe<T>(label: string, p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    console.error(`[pipeline] ${label}を読めませんでした${code ? ` (code=${code})` : ""}`);
    return fallback;
  }
}

async function readSources(now: number, refreshAfter?: number): Promise<Sources> {
  const db = createAdminClient();
  const [mail, line, contactForms, events, members, customers, whatsapp, customerPhones] = await Promise.all([
    safe("Gmail", loadMailInbox({ refreshAfter }), null),
    safe("公式LINEの受信", getInboxMessages({ sinceDays: LINE_DAYS, limit: 2000 }), []),
    safe("お問い合わせ", (async () => {
      const since = new Date(now - CONTACT_FORM_DAYS * 86400_000).toISOString();
      const { data, error } = await db.from("mail_messages")
        .select("from_address, from_name, subject, body_text, received_at, message_key")
        .eq("source", "contact_form").gte("received_at", since).order("received_at", { ascending: true }).limit(500);
      if (error) { if (isMissingTable(error)) return []; throw error; }
      return (data ?? []) as Sources["contactForms"];
    })(), []),
    safe("スケジュール", (async () => {
      const from = new Date(now - 60 * 86400_000).toISOString();
      const to = new Date(now + 120 * 86400_000).toISOString();
      const { data, error } = await db.from("personal_events").select("title, start_at").gte("start_at", from).lt("start_at", to).limit(3000);
      if (error) throw error;
      return ((data ?? []) as { title: string | null; start_at: string }[])
        .map((e) => ({ title: e.title ?? "", startMs: new Date(e.start_at).getTime() }))
        .filter((e) => e.title && Number.isFinite(e.startMs));
    })(), [] as ScheduleEvent[]),
    safe("担当者", getMembers(), []),
    safe("顧客", (async () => {
      const { data, error } = await fetchAllRows<{ id: string; email: string | null; status: string }>((f, t) =>
        db.from("customers").select("id, email, status").not("email", "is", null).order("id", { ascending: true }).range(f, t));
      if (error) throw error;
      return (data ?? []).filter((c) => normEmail(c.email)).map((c) => ({ id: c.id, email: normEmail(c.email), status: c.status }));
    })(), []),
    safe("WhatsApp", getWhatsappMessages({ sinceDays: LINE_DAYS, limit: 5000 }), []),
    safe("顧客の電話", (async () => {
      const { data, error } = await fetchAllRows<{ id: string; phone_number: string | null; status: string }>((f, t) =>
        db.from("customers").select("id, phone_number, status").not("phone_number", "is", null).order("id", { ascending: true }).range(f, t));
      if (error) throw error;
      return (data ?? []).map((c) => ({ id: c.id, phone: normPhone(c.phone_number), status: c.status })).filter((c) => c.phone);
    })(), [] as Sources["customerPhones"]),
  ]);
  return {
    threads: mail && mail.ok ? mail.threads : null,
    mailProblem: mail === null ? "unknown" : mail.ok ? undefined : mail.reason,
    line, contactForms, events, whatsapp, customerPhones,
    memberEmails: new Set(members.map((m) => normEmail(m.email)).filter(Boolean)),
    staff: members.filter((m) => canEditPipeline(m)).map((m) => ({ id: m.id, name: m.name, email: m.email, isOwner: m.isOwner, aliases: OWNER_ALIASES[m.id] })),
    customers,
  };
}

async function trialCustomerIds(customerIds: string[]): Promise<Set<string>> {
  if (customerIds.length === 0) return new Set();
  const db = createAdminClient();
  const { data, error } = await db.from("trial_lessons").select("customer_id").in("customer_id", customerIds.slice(0, 500));
  if (error) throw error;
  return new Set(((data ?? []) as { customer_id: string }[]).map((r) => r.customer_id));
}

let lastSyncAt = 0;
let inflight: Promise<PipelineSyncReport> | null = null;

/**
 * 取り込み。force でなければ60秒に1回まで（同じサーバーの中で）。同時に何人が開いても1回だけ走らせる。
 * 失敗しても例外を投げない（画面・cron を止めないため）。
 */
export async function syncPipeline(opts: { force?: boolean } = {}): Promise<PipelineSyncReport> {
  const now = Date.now();
  if (!opts.force && now - lastSyncAt < SYNC_EVERY_MS) return { tableMissing: false };
  if (!inflight) {
    inflight = runSync(opts.force ? now : undefined)
      .then((r) => { if (!r.tableMissing && !r.failed) lastSyncAt = Date.now(); return r; })
      .catch((e) => {
        const code = (e as { code?: string } | null)?.code;
        console.error(`[pipeline] 取り込みに失敗しました${code ? ` (code=${code})` : ""}`);
        return { tableMissing: false, failed: true } as PipelineSyncReport;
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

async function runSync(refreshAfter?: number): Promise<PipelineSyncReport> {
  const now = Date.now();
  const { rows, missing } = await readAll();
  if (missing) return { tableMissing: true };
  const src = await readSources(now, refreshAfter);

  const byKey = new Map<string, DbRow>(rows.map((r) => [`${r.kind}|${r.dedupe_key}`, r]));
  const applicantEmails = new Set(rows.filter((r) => r.kind === "applicant").map((r) => normEmail(r.email)).filter(Boolean));
  const mail = indexMail(src.threads ?? [], src.staff);

  // 1) 応募者
  const applicants = new Map<string, EntryFacts>();
  for (const f of applicantFactsFromMail(src.threads ?? [], src.memberEmails)) mergeFacts(applicants, f);
  for (const f of applicants.values()) if (f.email) applicantEmails.add(f.email);

  // 2) 新規のお客さま（応募者・スタッフのアドレスは入れない）
  const skipLead = new Set([...src.memberEmails, ...applicantEmails]);
  const leads = new Map<string, EntryFacts>();
  for (const f of leadFactsFromMail(src.threads ?? [], skipLead)) mergeFacts(leads, f);
  // LINE：アカウントと userId ごとに1行（古い順に読む）
  const lineTexts = new Map<string, string[]>();
  for (const m of [...src.line].reverse()) {
    if (!m.lineUserId) continue;
    const at = new Date(m.sentAt).getTime();
    if (m.text) {
      const k = lineKey(m.account, m.lineUserId);
      const a = lineTexts.get(k);
      if (a) a.push(m.text); else lineTexts.set(k, [m.text]);
    }
    mergeFacts(leads, {
      kind: "lead", source: m.account === "onsite" ? "line_onsite" : "line_store", key: lineKey(m.account, m.lineUserId),
      name: m.displayName, detail: clip(m.text ?? lineMessageTypeLabel(m.type, false), 100) || undefined,
      firstAtMs: at, lastInMs: at,
    });
  }
  // 公式LINE はこちらの返信が届かないので、お客さまがこちらを名前で呼んでいれば、それで担当を見抜く（2026-12-29）
  if (src.staff.length > 0) {
    for (const [k, texts] of lineTexts) {
      const f = leads.get(k);
      const who = f ? detectOwnerFromInbound(texts, src.staff) : undefined;
      if (f && who) f.ownerSeen = who;
    }
  }
  // WhatsApp：お客さまの番号ごとに1行（お客さまから1通も届いていない番号は入れない）。
  // アプリからこちらが送った返信（smb_message_echoes）も届くので、返信済み・最後のやりとりは自動で決まる。
  for (const g of groupWaLeads(src.whatsapp)) {
    mergeFacts(leads, {
      kind: "lead", source: "whatsapp", key: whatsappKey(g.waId), name: g.name, phone: formatWaPhone(g.waId),
      detail: clip(g.firstText, 100) || undefined, firstAtMs: g.firstAtMs, lastInMs: g.lastInMs, lastOutMs: g.lastOutMs,
      contactedSeen: contactedAfter(g.outTimes, g.firstInMs) || undefined,
      pitch: isSalesPitch(g.allText) || undefined,
    });
    // こちらの返信の語尾の名前 → 無ければ、お客さまがこちらを名前で呼んでいるか（2026-12-29）
    const wf = leads.get(whatsappKey(g.waId));
    const who = src.staff.length > 0 ? (detectOwnerFromChat(g.outTexts, src.staff) ?? detectOwnerFromInbound([g.allText], src.staff)) : undefined;
    if (wf && who) wf.ownerSeen = who;
  }
  // HP のお問い合わせ
  for (const c of src.contactForms) {
    const email = normEmail(c.from_address);
    if (!email || skipLead.has(email) || isBlockedLeadAddress(email)) continue;
    const info = contactFormInfo(c.body_text ?? "", c.subject ?? "");
    const at = new Date(c.received_at).getTime();
    mergeFacts(leads, {
      kind: "lead", source: "contact_form", key: emailKey(email), name: (c.from_name ?? "").trim() || undefined, email,
      phone: info.phone || undefined, detail: info.detail || undefined, firstAtMs: at, lastInMs: at,
      pitch: isSalesPitch(`${c.subject ?? ""}\n${c.body_text ?? ""}`) || undefined,
    });
  }

  // 3) もうある行も、事実を見直す（スケジュールの面談・こちらからの連絡・体験・入会）
  for (const r of rows) {
    const map = r.kind === "applicant" ? applicants : leads;
    if (!map.has(r.dedupe_key)) map.set(r.dedupe_key, { kind: r.kind, source: r.source, key: r.dedupe_key });
  }

  const customerByEmail = new Map(src.customers.map((c) => [c.email, c]));
  // 電話番号が同じ顧客が1人だけのときに、つなぐ（家族で同じ番号などはつながない）
  const phoneCount = new Map<string, number>();
  for (const c of src.customerPhones) phoneCount.set(c.phone, (phoneCount.get(c.phone) ?? 0) + 1);
  const customerByPhone = new Map(src.customerPhones.filter((c) => phoneCount.get(c.phone) === 1).map((c) => [c.phone, c]));
  const customerOf = (f: EntryFacts): { id: string; status: string } | undefined => {
    const row = byKey.get(`lead|${f.key}`);
    const byMail = customerByEmail.get(normEmail(f.email ?? row?.email));
    if (byMail) return byMail;
    if (f.source !== "whatsapp") return undefined; // 番号でつなぐのは WhatsApp の人だけ
    const ph = normPhone(f.phone ?? row?.phone);
    return ph ? customerByPhone.get(ph) : undefined;
  };
  const leadCustomerIds = [...leads.values()]
    .map((f) => customerOf(f))
    .filter((c): c is NonNullable<typeof c> => !!c).map((c) => c.id);
  const trials = await safe("体験レッスン", trialCustomerIds([...new Set(leadCustomerIds)]), new Set<string>());

  const enrich = (f: EntryFacts) => {
    const row = byKey.get(`${f.kind}|${f.key}`);
    const email = normEmail(f.email ?? row?.email);
    const rowFirst = row?.first_at ? new Date(row.first_at).getTime() : undefined;
    const firstAt = rowFirst === undefined ? f.firstAtMs : f.firstAtMs === undefined ? rowFirst : Math.min(rowFirst, f.firstAtMs);
    if (email) {
      const ins = mail.inByAddr.get(email) ?? [];
      const outs = mail.outByAddr.get(email) ?? [];
      if (ins.length > 0) f.lastInMs = Math.max(f.lastInMs ?? 0, ...ins);
      if (outs.length > 0) f.lastOutMs = Math.max(...outs);
      if (contactedAfter(outs, firstAt)) f.contactedSeen = true;
      const who = mail.ownerByAddr.get(email);
      if (who) f.ownerSeen = who.id;
    }
    if (f.kind === "applicant") {
      const name = row?.name || f.name || "";
      f.interviewAtMs = findInterview(name, src.events, now, firstAt);
    } else {
      const c = customerOf(f);
      if (c) {
        f.joined = c.status === "active";
        f.trial = trials.has(c.id) || c.status === "trial";
      }
    }
  };

  const inserts: Record<string, unknown>[] = [];
  const updates: { id: string; patch: Record<string, unknown> }[] = [];
  for (const map of [applicants, leads]) {
    for (const f of map.values()) {
      enrich(f);
      const row = byKey.get(`${f.kind}|${f.key}`);
      if (row) {
        const patch = patchRow(row, f, now);
        if (patch) updates.push({ id: row.id, patch });
        continue;
      }
      // まだ無い人：お客さまは、もう顧客（入会・退会）なら入れない
      if (f.kind === "lead") {
        const c = customerOf(f);
        if (c && (c.status === "active" || c.status === "inactive")) continue;
      }
      inserts.push(newRow(f, now));
    }
  }

  const db = createAdminClient();
  if (inserts.length > 0) {
    const { error } = await db.from(TABLE).upsert(inserts, { onConflict: "kind,dedupe_key", ignoreDuplicates: true });
    if (error) throw error;
  }
  const stamp = new Date().toISOString();
  for (let i = 0; i < updates.length; i += 8) {
    const chunk = updates.slice(i, i + 8);
    const results = await Promise.all(chunk.map((u) => db.from(TABLE).update({ ...u.patch, updated_at: stamp }).eq("id", u.id)));
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
  }
  return { tableMissing: false, mailProblem: src.mailProblem };
}

// ─── HP の応募フォームの受け口から ──────────────────────

/**
 * HP の応募フォーム（/api/recruit-webhook）が届いたその場で、応募者の1行を入れる（同じメールの人がいれば事実だけ足す）。
 * 失敗しても例外を投げない（受け口の LINE の通知を止めない）。表がまだ無いときも何もしない。
 */
export async function recordApplicantFromWebhook(body: Parameters<typeof applicantFromWebhook>[0]): Promise<void> {
  try {
    const info = applicantFromWebhook(body);
    if (!info.email) return;
    const now = Date.now();
    const f: EntryFacts = {
      kind: "applicant", source: "hp_form", key: emailKey(info.email), name: info.name || undefined, email: info.email,
      phone: info.phone || undefined, area: info.area || undefined, detail: info.detail || undefined, firstAtMs: now,
    };
    const db = createAdminClient();
    const { data, error } = await db.from(TABLE).select(COLS).eq("kind", "applicant").eq("dedupe_key", f.key).limit(1);
    if (error) {
      if (!isMissingTable(error)) console.error(`[pipeline] 応募を残せませんでした (code=${error.code ?? "-"})`);
      return;
    }
    const row = (data as DbRow[] | null)?.[0];
    if (row) {
      // もういる人（前にも応募した・メールで先に届いた）：最初の日は変えず、事実だけ足す
      const patch = patchRow(row, { ...f, firstAtMs: undefined, lastInMs: now }, now);
      if (patch) await db.from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", row.id);
      return;
    }
    const { error: insErr } = await db.from(TABLE).upsert(newRow(f, now), { onConflict: "kind,dedupe_key", ignoreDuplicates: true });
    if (insErr) console.error(`[pipeline] 応募を残せませんでした (code=${insErr.code ?? "-"})`);
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    console.error(`[pipeline] 応募を残せませんでした${code ? ` (code=${code})` : ""}`);
  }
}

// ─── 手で直す（サーバーアクションから。権限の確かめは呼ぶ側） ─────

async function getRow(id: string): Promise<DbRow | null> {
  const { data, error } = await createAdminClient().from(TABLE).select(COLS).eq("id", id).limit(1);
  if (error) throw error;
  return (data as DbRow[] | null)?.[0] ?? null;
}

async function update(id: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await createAdminClient().from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

/** 手で連絡・日程を変えたあとに、状況を前に進める（手で決めた状況・採用・見送りはそのまま） */
function forwardStatus(row: DbRow, contacted: boolean, interviewAt: string | null): string {
  const auto = row.kind === "applicant"
    ? autoApplicantStatus({ contacted, interviewAtMs: interviewAt ? new Date(interviewAt).getTime() : undefined, now: Date.now() })
    : autoLeadStatus({ replied: contacted });
  return advanceStatus(row.kind, row.status, auto, row.status_manual);
}

export class PipelineNotFound extends Error {}

export async function setPipelineStatus(id: string, status: string | "auto"): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  if (status === "auto") {
    const base = row.kind === "applicant"
      ? autoApplicantStatus({ contacted: row.contacted, interviewAtMs: row.interview_at ? new Date(row.interview_at).getTime() : undefined, now: Date.now() })
      : autoLeadStatus({ replied: row.contacted });
    await update(id, { status: base, status_manual: false });
    return;
  }
  // やりとり完了：ここまで対応した、の意味。返信済みにし、いまを「こちらから送った時刻」として残す
  // （そのあと相手からまた届くと、取り込みで「やりとり中」に戻る。2026-12-29）
  if (row.kind === "lead" && status === "closed") {
    const nowIso = new Date().toISOString();
    await update(id, {
      status, status_manual: true, contacted: true, contacted_manual: true,
      ...(!row.last_out_at || row.last_out_at < nowIso ? { last_out_at: nowIso } : {}),
    });
    return;
  }
  await update(id, { status, status_manual: true });
}

/** 担当を手で決める。null で「自動」に戻す（担当は空になり、また見抜く） */
export async function setPipelineOwner(id: string, memberId: string | null): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  await update(id, memberId ? { owner_member_id: memberId, owner_manual: true } : { owner_member_id: null, owner_manual: false });
}

/**
 * ポータルでその行を動かした人（返信済みを押した・メモを書いた・顧客と体験を登録した・やりとり完了にした）を担当にする。
 * 公式LINE・WhatsApp はこちらの返信にだれが打ったかの印が無いので、これで担当を決める。手で決めた担当は変えない。失敗しても止めない。
 */
export async function touchPipelineOwner(id: string, actorId: string | undefined): Promise<void> {
  if (!actorId) return;
  try {
    const row = await getRow(id);
    if (!row || row.owner_manual || row.owner_member_id === actorId) return;
    await update(id, { owner_member_id: actorId });
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    console.error(`[pipeline] 担当を入れられませんでした${code ? ` (code=${code})` : ""}`);
  }
}

export async function setPipelineContacted(id: string, contacted: boolean): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  // 公式LINEはこちらの返信が記録されないので、「返信済み」を押した時刻を「こちらから送った時刻」として残す。
  // そのあと相手からまた届くと、一覧に「返事あり」と出て「こちらの番」に戻る（2026-12-17）
  const line = row.source === "line_store" || row.source === "line_onsite";
  const nowIso = new Date().toISOString();
  const lastOut = contacted && line && (!row.last_out_at || row.last_out_at < nowIso) ? { last_out_at: nowIso } : {};
  await update(id, { contacted, contacted_manual: contacted, status: forwardStatus(row, contacted, row.interview_at), ...lastOut });
}

/** 面談の日時。null で消すと、スケジュールからの自動に戻る */
export async function setPipelineInterview(id: string, iso: string | null): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  await update(id, iso
    ? { interview_at: iso, interview_manual: true, status: forwardStatus(row, row.contacted, iso) }
    : { interview_at: null, interview_manual: false, ...clearedInterviewStatus(row) });
}

/** 面談の日時を消したとき（延期で日が決まっていない）は、「面談予定」「面談済み」から連絡の段に戻す。採用・見送りはそのまま（2026-12-23） */
function clearedInterviewStatus(row: DbRow): { status?: string } {
  if (row.kind !== "applicant" || (row.status !== "scheduled" && row.status !== "interviewed")) return {};
  return { status: row.contacted ? "contacted" : "new" };
}

/** 面談の予定の題（スケジュールからの自動の読み取り＝「面談」と名前、とも合う） */
export function interviewEventTitle(name: string): string {
  return `トレーナー応募の面談：${name || "応募者"}`;
}

/**
 * 面談の日時に合わせて、スケジュールの予定を作る・直す・消す（2026-12-18〜）。
 * 予定の持ち主は保存した人、参加者は選んだ人（持ち主は除く）、色は赤（面談の色）、1時間。
 * iso が null なら、この画面で作った予定を消す。前に作った予定が消されていたら、新しく作る。
 * 返り値の notifyIds は、新しく入った参加者（LINE で知らせる相手）。
 */
export async function syncInterviewEvent(
  id: string,
  iso: string | null,
  opts: { ownerId: string; participantIds: string[] },
): Promise<{ name: string; eventId?: string; notifyIds: string[] }> {
  const db = createAdminClient();
  const { data, error } = await db.from(TABLE).select("id, name, kind, interview_event_id").eq("id", id).limit(1);
  if (error) throw error;
  const row = (data as { id: string; name: string | null; kind: string; interview_event_id: string | null }[] | null)?.[0];
  if (!row) throw new PipelineNotFound();
  const name = row.name ?? "";
  const existing = row.interview_event_id ? await getPersonalEvent(row.interview_event_id).catch(() => null) : null;

  if (!iso) {
    if (existing) await deletePersonalEvent(existing.id);
    if (row.interview_event_id) await update(id, { interview_event_id: null });
    return { name, notifyIds: [] };
  }

  const endAt = new Date(new Date(iso).getTime() + 60 * 60 * 1000).toISOString();
  const participants = Array.from(new Set(opts.participantIds.filter((p) => p && p !== opts.ownerId)));
  if (existing) {
    const before = new Set([existing.memberId, ...existing.participantIds]);
    const owner = existing.memberId;
    const parts = participants.filter((p) => p !== owner);
    if (!parts.includes(opts.ownerId) && opts.ownerId !== owner) parts.push(opts.ownerId);
    await updatePersonalEvent(existing.id, { title: interviewEventTitle(name), startAt: iso, endAt, allDay: false, participantIds: parts, color: "red" });
    return { name, eventId: existing.id, notifyIds: parts.filter((p) => !before.has(p)) };
  }
  const created = await addPersonalEvent({
    memberId: opts.ownerId, createdBy: opts.ownerId,
    title: interviewEventTitle(name), allDay: false, startAt: iso, endAt,
    location: null, memo: "「トレーナー応募」の画面から入れた予定です。日時を直すときは、その画面で直してください。",
    color: "red", participantIds: participants, notify: true,
  });
  await update(id, { interview_event_id: created.id });
  return { name, eventId: created.id, notifyIds: participants };
}

/** 面談の予定（この画面で作ったもの）の参加者。画面の初期値に使う。列が無い・予定が消えていれば空 */
export async function loadInterviewEvents(): Promise<Record<string, { ownerId: string; participantIds: string[] }>> {
  const db = createAdminClient();
  const { data, error } = await db.from(TABLE).select("id, interview_event_id").not("interview_event_id", "is", null);
  if (error || !data) return {};
  const rows = data as { id: string; interview_event_id: string }[];
  const out: Record<string, { ownerId: string; participantIds: string[] }> = {};
  await Promise.all(rows.map(async (r) => {
    const ev = await getPersonalEvent(r.interview_event_id).catch(() => null);
    if (ev) out[r.id] = { ownerId: ev.memberId, participantIds: ev.participantIds };
  }));
  return out;
}

export async function setPipelineMemo(id: string, memo: string): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  await update(id, { memo: memo.trim() ? memo.trim().slice(0, 2000) : null });
}

export async function setPipelineHidden(id: string, hidden: boolean): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  await update(id, { hidden });
}

export class PipelineDuplicate extends Error {}

/** 手で応募者・新規のお客さまを足す（Instagram・Threads・LINE・紹介など）。同じメールの人がもういれば PipelineDuplicate */
export async function addPipelineApplicant(input: {
  kind?: PipelineKind; name: string; email?: string; phone?: string; area?: string; source: string; detail?: string; firstAtIso?: string;
}): Promise<void> {
  const email = normEmail(input.email);
  const key = email ? emailKey(email) : manualKey(randomUUID());
  const now = Date.now();
  const row = newRow({
    kind: input.kind ?? "applicant", source: input.source, key, name: input.name, email: email || undefined, phone: input.phone || undefined,
    area: input.area || undefined, detail: input.detail || undefined,
    firstAtMs: input.firstAtIso ? new Date(input.firstAtIso).getTime() : now,
  }, now);
  const { data, error } = await createAdminClient().from(TABLE).upsert(row, { onConflict: "kind,dedupe_key", ignoreDuplicates: true }).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new PipelineDuplicate();
}


/** 「顧客と体験を登録」で使う、1行の基本（2026-12-21） */
export async function getPipelineBasics(id: string): Promise<{ kind: PipelineKind; source: string; name: string; email?: string; phone?: string; status: string } | null> {
  const row = await getRow(id);
  if (!row) return null;
  return { kind: row.kind as PipelineKind, source: row.source, name: row.name ?? "", email: row.email ?? undefined, phone: row.phone ?? undefined, status: row.status };
}

/**
 * 「顧客と体験を登録」のあと、その行を「体験予約済み」にする（2026-12-21 尚樹「ボタン足して」）。
 * 自動のまま（status_manual=false）にしておくので、入会すれば自動で先へ進む。体験より前には戻らない（advanceStatus は前にだけ進む）。
 * メール・電話が空なら、登録に使ったものを入れる（あとで顧客とつながる）。入会・見送りの行は変えない。
 */
export async function markPipelineTrial(id: string, fill: { email?: string; phone?: string }): Promise<void> {
  const row = await getRow(id);
  if (!row) throw new PipelineNotFound();
  if (row.status === "joined" || row.status === "declined") return;
  const patch: Record<string, unknown> = { status: "trial", status_manual: false };
  if (fill.email && !(row.email ?? "").trim()) patch.email = fill.email;
  if (fill.phone && !(row.phone ?? "").trim()) patch.phone = fill.phone;
  await update(id, patch);
}
