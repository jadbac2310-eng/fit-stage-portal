import { ImapFlow, type FetchMessageObject, type MessageStructureObject } from "imapflow";
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser";
import {
  baseSubject, classifyMessage, classifyThread, htmlToPlainText, isForwarderFeedbackId, maskAddress, snippetOf, tidyBody,
  type MailAutoHeaders, type MailClass,
} from "./mail-inbox-classify";
import type { MailInboxFailure, MailMessageView, MailThreadView } from "./mail-inbox-types";

/**
 * メールの受信箱（/mail-inbox。2026-12-13 尚樹「サムにも info@ のメールを見せたい。Gmail のパスワードは渡したくない」）。
 *
 * FIT STAGE の Gmail に届いたメールを、画面を開いたときにその場で読む。**見るだけ**。
 *   - 保存しない（新しい表は無い）。サーバーのメモリに 90 秒だけ結果を持つ（同じ内容を何度も取りに行かないため）。
 *   - アカウントは確定メールを送っているのと同じ STORE_GMAIL_USER／STORE_GMAIL_APP_PASSWORD（lib/mailer.ts の store）。
 *     無ければ「設定がありません」と出すだけで、default（GMAIL_USER）には落とさない＝別の人の受信箱を出さないため。
 *   - imap.gmail.com:993（TLS）。**読み取り専用で開く**（EXAMINE）。既読にしない・フラグを変えない・移動しない。
 *     このファイルには、送る・消す・印を付ける処理を足さない。
 *   - 読むのは「すべてのメール」（special-use \All で探す。日本語の名前に頼らない）。直近14日・新しい順に最大80通。下書きは除く。
 *   - 1通は先頭の 150KB まで（大きい添付で遅くならないように）。添付はファイル名だけ。
 *   - 全体で20秒まで。超えたら「時間切れ」。
 * だれに何を見せるかの決まりは lib/mail-inbox-classify.ts（スタッフには、英語の人のメールとトレーナーの応募だけ）。
 * ここの import は相対パスだけにしてある（tests/ から Next なしで動かすため）。
 */

const WINDOW_DAYS = 14;
const MAX_MESSAGES = 80;
const MAX_SOURCE_BYTES = 150_000;
const MAX_BODY_CHARS = 6000;
const TOTAL_TIMEOUT_MS = 20_000;
/** 取ってきた結果をサーバーのメモリに持つ時間 */
const CACHE_MS = 90_000;
/** 「更新」を押しても、これより新しい結果があれば取り直さない（続けて押されても Gmail に何度もつながない） */
const MIN_REFRESH_MS = 15_000;

export interface MailInboxCredentials { user: string; pass: string }

/** Gmail のログイン情報。lib/mailer.ts の store と同じ取り方（空白入りのアプリパスワードは空白を取る）。未設定なら null */
export function mailInboxCredentials(env: NodeJS.ProcessEnv = process.env): MailInboxCredentials | null {
  const user = env.STORE_GMAIL_USER?.trim();
  const pass = env.STORE_GMAIL_APP_PASSWORD?.trim().replace(/\s+/g, "");
  if (!user || !pass) return null;
  return { user, pass };
}

/** こちらのアドレス（ここから出たメールは「こちらの返信」として扱う） */
export function ownAddresses(user: string, env: NodeJS.ProcessEnv = process.env): string[] {
  return [user, env.STORE_MAIL_FROM, "info@fitstage.jp"]
    .map((a) => (a ?? "").trim().toLowerCase())
    .filter((a, i, all) => a !== "" && all.indexOf(a) === i);
}

/** Gmail から取ってきたままの1通 */
export interface RawMail {
  uid: number;
  /** Gmail のスレッド番号（X-GM-THRID）。Gmail でないサーバーでは無い */
  threadId?: string;
  /** Gmail のラベル（\Sent・\Draft など） */
  labels: string[];
  flags: string[];
  internalDate?: Date;
  /** 元の大きさ（バイト） */
  size?: number;
  /** 先頭 MAX_SOURCE_BYTES までの生のメール */
  source: Buffer;
  /** BODYSTRUCTURE から読んだ添付のファイル名（中身は取っていない） */
  structureNames: string[];
}

/** つなぐ先（既定は Gmail。テストで作り物のサーバーにつなぐときだけ変える） */
export interface ImapTarget { host: string; port: number; secure: boolean }
const GMAIL: ImapTarget = { host: "imap.gmail.com", port: 993, secure: true };

class MailInboxError extends Error {
  constructor(public reason: MailInboxFailure, public detail: string) {
    super(reason);
  }
}

function attachmentNamesOf(node: MessageStructureObject | undefined, out: string[] = []): string[] {
  if (!node) return out;
  const name = node.dispositionParameters?.filename ?? node.parameters?.name;
  const isAttachment = (node.disposition ?? "").toLowerCase() === "attachment";
  if (name && (isAttachment || !/^(text|multipart)\//i.test(node.type))) out.push(name);
  else if (isAttachment && !/^multipart\//i.test(node.type)) out.push(node.type);
  for (const child of node.childNodes ?? []) attachmentNamesOf(child, out);
  return out;
}

function toDate(v: Date | string | undefined): Date | undefined {
  if (!v) return undefined;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function failureOf(err: unknown, timedOut: boolean): MailInboxError {
  if (err instanceof MailInboxError) return err;
  const e = (err ?? {}) as { code?: string; authenticationFailed?: boolean; responseText?: string; serverResponseCode?: string; message?: string };
  const text = `${e.responseText ?? ""} ${e.message ?? ""}`;
  const detail = `code=${e.code ?? "-"} server=${e.serverResponseCode ?? "-"}`;
  if (timedOut) return new MailInboxError("timeout", detail);
  if (/not enabled for IMAP|IMAP access is disabled|IMAP is disabled/i.test(text)) return new MailInboxError("imap_disabled", detail);
  if (e.authenticationFailed || e.serverResponseCode === "AUTHENTICATIONFAILED" || /Invalid credentials|Application-specific password/i.test(text)) {
    return new MailInboxError("auth", detail);
  }
  if (/TIMEOUT|ETIMEDOUT|ETIMEOUT/i.test(e.code ?? "")) return new MailInboxError("timeout", detail);
  if (/^(ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|NoConnection|EConnectionClosed|ClosedAfterConnectTLS|ClosedAfterConnectText)$/.test(e.code ?? "")) {
    return new MailInboxError("network", detail);
  }
  return new MailInboxError("unknown", detail);
}

/**
 * Gmail につないで、直近のメールを読み取り専用で取ってくる。
 * 既読にしない（EXAMINE で開き、本文は BODY.PEEK で読む）。送る・消す・印を付ける命令は使わない。
 */
export async function fetchRawMails(
  creds: MailInboxCredentials,
  opts: { target?: ImapTarget; now?: Date; timeoutMs?: number } = {},
): Promise<{ mails: RawMail[]; mailbox: "all" | "inbox"; capped: boolean }> {
  const target = opts.target ?? GMAIL;
  const now = opts.now ?? new Date();
  const timeoutMs = opts.timeoutMs ?? TOTAL_TIMEOUT_MS;
  const client = new ImapFlow({
    host: target.host,
    port: target.port,
    secure: target.secure,
    auth: { user: creds.user, pass: creds.pass },
    logger: false, // 通信の中身（アドレス・件名）をログに出さない
    disableAutoIdle: true,
    connectionTimeout: Math.min(8000, timeoutMs),
    greetingTimeout: Math.min(8000, timeoutMs),
    socketTimeout: timeoutMs,
  });
  // 切れたときの error を拾っておく（拾わないと Node が止まる）。理由は下の catch で見る
  client.on("error", () => {});

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try { client.close(); } catch { /* もう切れている */ }
  }, timeoutMs);

  try {
    await client.connect();
    const boxes = await client.list();
    const all = boxes.find((b) => b.specialUse === "\\All");
    const path = all?.path ?? "INBOX";
    // 読み取り専用（EXAMINE）。これで開いている間は、サーバーがフラグの変更を受け付けない
    const box = await client.mailboxOpen(path, { readOnly: true });
    if (!box.readOnly) throw new MailInboxError("unknown", "mailbox was not opened read-only");

    const since = new Date(now.getTime() - WINDOW_DAYS * 86400_000);
    const found = await client.search({ since, draft: false }, { uid: true });
    const uids = (Array.isArray(found) ? found : []).sort((a, b) => b - a);
    const picked = uids.slice(0, MAX_MESSAGES);
    const mails: RawMail[] = [];
    if (picked.length > 0) {
      const query = {
        uid: true, flags: true, internalDate: true, size: true, threadId: true, labels: true, bodyStructure: true,
        source: { start: 0, maxLength: MAX_SOURCE_BYTES },
      };
      for await (const m of client.fetch(picked, query, { uid: true }) as AsyncIterable<FetchMessageObject>) {
        if (!m.source) continue;
        mails.push({
          uid: m.uid,
          threadId: m.threadId,
          labels: [...(m.labels ?? [])],
          flags: [...(m.flags ?? [])],
          internalDate: toDate(m.internalDate),
          size: m.size,
          source: m.source,
          structureNames: attachmentNamesOf(m.bodyStructure),
        });
      }
    }
    try { await client.logout(); } catch { /* 読み終わっているので、切り方の失敗は気にしない */ }
    return { mails, mailbox: all ? "all" : "inbox", capped: uids.length > MAX_MESSAGES };
  } catch (err) {
    try { client.close(); } catch { /* もう切れている */ }
    throw failureOf(err, timedOut);
  } finally {
    clearTimeout(timer);
  }
}

// ─── 取ってきたメールを、画面の形にする ───────────────

function firstAddress(a: AddressObject | AddressObject[] | undefined): { name: string; address: string } {
  const list = Array.isArray(a) ? a : a ? [a] : [];
  for (const obj of list) {
    for (const v of obj.value ?? []) {
      if (v.address) return { name: (v.name ?? "").trim(), address: v.address.trim().toLowerCase() };
      // グループ（名前: a@x, b@y;）の中
      for (const g of v.group ?? []) if (g.address) return { name: (g.name ?? "").trim(), address: g.address.trim().toLowerCase() };
    }
  }
  return { name: "", address: "" };
}

function allAddresses(...lists: Array<AddressObject | AddressObject[] | undefined>): string[] {
  const out: string[] = [];
  for (const a of lists) {
    for (const obj of Array.isArray(a) ? a : a ? [a] : []) {
      for (const v of obj.value ?? []) {
        if (v.address) out.push(v.address.trim().toLowerCase());
        for (const g of v.group ?? []) if (g.address) out.push(g.address.trim().toLowerCase());
      }
    }
  }
  return out;
}

const RE_ADDRESS_IN_TEXT = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

function headerValue(parsed: ParsedMail, key: string): string | undefined {
  const line = parsed.headerLines.find((h) => h.key === key)?.line;
  if (line === undefined) return undefined;
  return line.slice(line.indexOf(":") + 1).replace(/\s+/g, " ").trim();
}

function autoHeadersOf(parsed: ParsedMail): MailAutoHeaders {
  const keys = new Set(parsed.headerLines.map((h) => h.key));
  return {
    listUnsubscribe: keys.has("list-unsubscribe"),
    listId: keys.has("list-id"),
    precedence: headerValue(parsed, "precedence"),
    autoSubmitted: headerValue(parsed, "auto-submitted"),
    // 転送サービス（ImprovMX）が付ける Feedback-ID は数えない。元のメールの Feedback-ID（一斉配信の印）だけを見る
    feedbackId: parsed.headerLines.some((h) => h.key === "feedback-id" && !isForwarderFeedbackId(h.line.slice(h.line.indexOf(":") + 1))),
    autoReply: keys.has("x-autoreply") || keys.has("x-autorespond"),
  };
}

interface BuiltMessage extends MailMessageView {
  cls: MailClass;
  atMs: number;
  threadKey: string;
  /** 宛先（To・Cc）のアドレス。画面には送らない */
  recipients: string[];
  /** 届いたメールから分かる、相手のアドレス（差出人・Reply-To・本文に書いてあるアドレス）。画面には送らない */
  contacts: string[];
}

/** サーバーの中で持つスレッド。staffHidden は画面に送らない */
export interface InboxThread extends MailThreadView {
  /** スタッフには出さない「こちらのメール」（このスレッドの相手とは別の人あてのもの）の id */
  staffHidden: string[];
  /**
   * こちらのメールの宛先（To・Cc のアドレス。メールの id → アドレス）。画面には送らない。
   * 応募者・新規のお客さま（lib/pipeline.ts）で「こちらから連絡したか」を見るのに使う。
   */
  recipients: Record<string, string[]>;
}

function idList(v: string | string[] | undefined): string[] {
  return (Array.isArray(v) ? v : v ? [v] : []).map((s) => s.trim()).filter(Boolean);
}

async function parseOne(raw: RawMail, own: Set<string>): Promise<(BuiltMessage & { messageId: string; refs: string[] }) | null> {
  // 下書きは出さない（検索でも除いているが、ラベルでも確かめる）
  if (raw.flags.includes("\\Draft") || raw.labels.includes("\\Draft")) return null;
  let parsed: ParsedMail;
  try {
    parsed = await simpleParser(raw.source, { skipImageLinks: true, skipTextToHtml: true, skipTextLinks: true, maxHtmlLengthToParse: 400_000 });
  } catch {
    return null; // 読めないメールは出さない
  }
  const from = firstAddress(parsed.from);
  const to = firstAddress(parsed.to);
  const outgoing = raw.labels.includes("\\Sent") || (from.address !== "" && own.has(from.address));
  const subject = (parsed.subject ?? "").trim();
  const rawText = parsed.text && parsed.text.trim() !== "" ? parsed.text : parsed.html ? htmlToPlainText(parsed.html) : "";
  const body = tidyBody(rawText, MAX_BODY_CHARS);
  const names = [...raw.structureNames, ...parsed.attachments.map((a) => a.filename ?? "")]
    .map((n) => n.trim())
    .filter((n, i, all) => n !== "" && all.indexOf(n) === i);
  const cls = classifyMessage({
    outgoing, fromAddress: from.address, subject, text: body.text, headers: autoHeadersOf(parsed), attachmentNames: names,
  });
  const at = raw.internalDate ?? parsed.date ?? new Date(0);
  return {
    id: String(raw.uid),
    at: at.toISOString(),
    atMs: at.getTime(),
    kind: cls.kind,
    // こちらのメールは、差出人（設定のアドレス）を画面に出さない
    fromName: outgoing ? "" : (from.name || from.address),
    fromAddress: outgoing ? "" : from.address,
    toLabel: outgoing ? (to.name || to.address) : "",
    subject,
    text: body.text,
    truncated: body.truncated || (raw.size ?? 0) > raw.source.length,
    attachments: names,
    cls,
    recipients: allAddresses(parsed.to, parsed.cc),
    contacts: outgoing ? [] : [from.address, ...allAddresses(parsed.replyTo), ...(body.text.toLowerCase().match(RE_ADDRESS_IN_TEXT) ?? [])].filter(Boolean),
    threadKey: raw.threadId ? `t:${raw.threadId}` : "",
    messageId: (parsed.messageId ?? "").trim(),
    refs: [...idList(parsed.inReplyTo), ...idList(parsed.references)],
  };
}

/**
 * 取ってきたメールをスレッドにまとめ、見分けを付ける（新しいスレッドが上）。
 * スレッドは Gmail のスレッド番号でまとめる。番号が無いサーバーでは、返信の関係（In-Reply-To・References）でまとめる。
 */
export async function buildThreads(raws: RawMail[], own: string[]): Promise<InboxThread[]> {
  const ownSet = new Set(own.map((a) => a.toLowerCase()));
  const parsedAll = await Promise.all(raws.map((r) => parseOne(r, ownSet)));
  const msgs = parsedAll.filter((m): m is NonNullable<typeof m> => m !== null).sort((a, b) => a.atMs - b.atMs || Number(a.id) - Number(b.id));

  // スレッド番号が無いとき：親のメールが取れていれば同じまとまりに
  const keyByMessageId = new Map<string, string>();
  for (const m of msgs) {
    if (!m.threadKey) {
      const parent = m.refs.map((r) => keyByMessageId.get(r)).find((k) => k !== undefined);
      m.threadKey = parent ?? `m:${m.messageId || m.id}`;
    }
    if (m.messageId) keyByMessageId.set(m.messageId, m.threadKey);
  }

  const groups = new Map<string, typeof msgs>();
  for (const m of msgs) {
    const g = groups.get(m.threadKey);
    if (g) g.push(m); else groups.set(m.threadKey, [m]);
  }

  const threads: InboxThread[] = [];
  for (const [key, group] of groups) {
    const flags = classifyThread(group.map((m) => ({ ...m.cls, at: m.atMs })));
    // こちらのメールのうち、このスレッドの相手（届いたメールの差出人・Reply-To・本文にあるアドレス）あてでないものは、スタッフに出さない。
    // Gmail が、同じ件名の別のお客様あてのメール（確定メールなど）を1つのスレッドにまとめることがあるため
    const contacts = new Set(group.flatMap((m) => m.contacts));
    const staffHidden = group.filter((m) => m.kind === "outgoing" && !m.recipients.some((a) => contacts.has(a))).map((m) => m.id);
    const recipients: Record<string, string[]> = {};
    for (const m of group) if (m.kind === "outgoing") recipients[m.id] = m.recipients;
    const last = group[group.length - 1];
    const lastIncoming = [...group].reverse().find((m) => m.kind !== "outgoing");
    const head = lastIncoming ?? last;
    threads.push({
      id: key,
      subject: baseSubject(group[0].subject) || group[0].subject,
      lastAt: last.at,
      who: lastIncoming ? lastIncoming.fromName : last.toLabel,
      snippet: snippetOf(head.text),
      flags,
      staffHidden,
      recipients,
      messages: group.map((m) => ({
        id: m.id, at: m.at, kind: m.kind, fromName: m.fromName, fromAddress: m.fromAddress, toLabel: m.toLabel,
        subject: m.subject, text: m.text, truncated: m.truncated, attachments: m.attachments,
      })),
    });
  }
  return threads.sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
}

/**
 * その人に見せてよいスレッドだけにする。**ブラウザに送る前に、必ずここを通す。**
 * 管理者は全部。スタッフは staffVisible のスレッドだけ（英語の人のメール・トレーナーの応募）。
 */
/**
 * だれに何を見せるか。true＝管理者（全部）／"reception"＝受付の担当（サム・野口。lib/pipeline-access.ts）／false＝スタッフ。
 * 受付の担当（2026-12-21 尚樹、あいみ「info 宛のメール見られへんかも」）：人のメール（日本語も）・HPのフォームの通知・応募を見る。
 * 自動のお知らせ（請求・セキュリティ・サービスの通知など）が1通でも入っているスレッドは出さない。
 */
export function threadsFor(threads: InboxThread[], isAdmin: boolean | "reception"): MailThreadView[] {
  // サーバーの中だけで使う印（staffHidden・recipients）は、画面に送る形から外す
  const view = (t: InboxThread): MailThreadView => ({
    id: t.id, subject: t.subject, lastAt: t.lastAt, who: t.who, snippet: t.snippet, flags: t.flags, messages: t.messages,
  });
  if (isAdmin === true) return threads.map(view);
  if (isAdmin === "reception") {
    return threads
      .filter((t) =>
        t.messages.some((m) => m.kind !== "outgoing")
        && t.messages.every((m) => m.kind !== "auto"),
      )
      .map((t) => ({ ...view(t), messages: t.messages.filter((m) => !t.staffHidden.includes(m.id)) }));
  }
  return threads
    .filter((t) =>
      t.flags.staffVisible
      // 念のため：届いたメールがあり、それが「人のメール」か「応募フォームの通知」だけのスレッドに限る
      && t.messages.some((m) => m.kind !== "outgoing")
      && t.messages.every((m) => m.kind === "outgoing" || m.kind === "human" || m.kind === "recruit_form"),
    )
    .map((t) => ({ ...view(t), messages: t.messages.filter((m) => !t.staffHidden.includes(m.id)) }));
}

// ─── 読み込み（結果を短い時間だけ持つ） ───────────────

export type MailInboxLoad =
  | { ok: true; fetchedAt: number; threads: InboxThread[]; mailbox: "all" | "inbox"; capped: boolean; account: string }
  | { ok: false; fetchedAt: number; reason: MailInboxFailure };

let cached: MailInboxLoad | null = null;
let inflight: Promise<MailInboxLoad> | null = null;

async function loadFresh(): Promise<MailInboxLoad> {
  const creds = mailInboxCredentials();
  if (!creds) return { ok: false, fetchedAt: Date.now(), reason: "not_configured" };
  try {
    const { mails, mailbox, capped } = await fetchRawMails(creds);
    const threads = await buildThreads(mails, ownAddresses(creds.user));
    return { ok: true, fetchedAt: Date.now(), threads, mailbox, capped, account: maskAddress(creds.user) };
  } catch (err) {
    const e = err instanceof MailInboxError ? err : failureOf(err, false);
    // ログには理由とコードだけ（アドレス・パスワード・メールの中身は出さない）
    console.error(`[mail-inbox] Gmail を読めませんでした: ${e.reason} (${e.detail})`);
    return { ok: false, fetchedAt: Date.now(), reason: e.reason };
  }
}

/**
 * 持っている結果をそのまま使ってよいか。
 *   - うまく読めた結果は90秒、つながらなかった結果は15秒だけ使う（ログインの失敗を続けて繰り返さない）
 *   - 「更新」を押した時刻（refreshAfter）より古い結果は使わない。ただし15秒以内に読んだばかりなら使う
 *   - おかしな refreshAfter（数字でない・1分より先の未来）は、押していないのと同じ
 */
export function canReuseMailInbox(have: { ok: boolean; fetchedAt: number }, now: number, refreshAfter?: number): boolean {
  const age = now - have.fetchedAt;
  const pressed = refreshAfter !== undefined && Number.isFinite(refreshAfter) && refreshAfter > 0 && refreshAfter <= now + 60_000 ? refreshAfter : undefined;
  const wantsFresh = pressed !== undefined && have.fetchedAt < pressed && age >= MIN_REFRESH_MS;
  return !wantsFresh && age < (have.ok ? CACHE_MS : MIN_REFRESH_MS);
}

/**
 * 受信箱を読む。持っている結果が使えればそれを返す（絞り込みは、返ってきた結果に呼ぶ側が毎回かける）。
 * 同時に何人が開いても、Gmail につなぐのは1回だけ。
 */
export async function loadMailInbox(opts: { refreshAfter?: number } = {}): Promise<MailInboxLoad> {
  if (cached && canReuseMailInbox(cached, Date.now(), opts.refreshAfter)) return cached;
  if (!inflight) {
    inflight = loadFresh()
      .then((r) => { cached = r; return r; })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

/** テスト用：持っている結果を捨てる */
export function clearMailInboxCache(): void {
  cached = null;
  inflight = null;
}
