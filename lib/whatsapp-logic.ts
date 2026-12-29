import crypto from "crypto";

/**
 * WhatsApp（会社の番号の WhatsApp Business アプリ）のメッセージを読む「計算だけ」の部分（2026-12-18 尚樹「WhatsApp の API 取って組み込めないか」）。
 * DB・ネットにつながない（テスト tests/whatsapp.test.mjs）。
 *
 * Meta の WhatsApp Cloud API の Webhook の形を読む：
 *   messages           … お客さまから届いたメッセージ（value.messages・value.contacts）
 *   smb_message_echoes … WhatsApp Business アプリからこちらが送ったメッセージ（共存 coexistence のとき。value.message_echoes）
 *   history            … つないだときに取り込む過去6か月のやりとり（value.history[].threads[].messages）
 * グループのやりとりは Meta が送ってこない。画像などは中身を残さず、種類と説明文（caption）だけ。
 */

export type WaDirection = "in" | "out";

export interface WaRow {
  wa_message_id: string;
  /** お客さまの WhatsApp の番号（数字だけ。国番号から） */
  wa_id: string;
  direction: WaDirection;
  profile_name: string | null;
  message_type: string;
  text: string | null;
  business_phone: string | null;
  sent_at: string;
}

const digits = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\D/g, "") : "");

/** X-Hub-Signature-256（"sha256=…"）を App Secret で確かめる。鍵か署名が無ければ false */
export function verifyMetaSignature(secret: string | undefined, rawBody: string, header: string | null): boolean {
  if (!secret || !header || !header.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(header.slice("sha256=".length), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** 文字の比べ（長さが違えば false。中身は同じ時間で比べる） */
export function safeEqual(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

type AnyMsg = {
  id?: string; from?: string; to?: string; timestamp?: string | number; type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: { caption?: string }; video?: { caption?: string }; document?: { caption?: string; filename?: string };
  reaction?: { emoji?: string };
};

/** 文として残すもの（テキスト・ボタン・説明文）。無ければ null */
export function messageText(m: AnyMsg): string | null {
  const t = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title
    ?? m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? (m.type === "reaction" ? m.reaction?.emoji : undefined);
  const s = (t ?? "").trim();
  return s ? s.slice(0, 4000) : null;
}

function toIso(ts: string | number | undefined): string {
  const n = Number(ts);
  return new Date(Number.isFinite(n) && n > 0 ? n * 1000 : Date.now()).toISOString();
}

/** Webhook の中身から、残す行を取り出す（分からない形は飛ばす） */
export function parseWhatsappWebhook(body: unknown): WaRow[] {
  const out: WaRow[] = [];
  const b = body as { entry?: { changes?: { field?: string; value?: Record<string, unknown> }[] }[] } | null;
  for (const entry of b?.entry ?? []) {
    for (const ch of entry?.changes ?? []) {
      const v = (ch?.value ?? {}) as {
        metadata?: { display_phone_number?: string };
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: AnyMsg[];
        message_echoes?: AnyMsg[];
        history?: { threads?: { id?: string; messages?: AnyMsg[] }[] }[];
      };
      const biz = digits(v.metadata?.display_phone_number) || null;
      const push = (m: AnyMsg, waId: string, direction: WaDirection, name: string | null) => {
        if (!m?.id || !waId) return;
        out.push({
          wa_message_id: String(m.id), wa_id: waId, direction, profile_name: name,
          message_type: m.type ?? "unknown", text: messageText(m), business_phone: biz, sent_at: toIso(m.timestamp),
        });
      };
      if (ch?.field === "messages") {
        const names = new Map((v.contacts ?? []).map((c) => [digits(c.wa_id), (c.profile?.name ?? "").trim() || null]));
        for (const m of v.messages ?? []) {
          const waId = digits(m.from);
          push(m, waId, "in", names.get(waId) ?? null);
        }
      } else if (ch?.field === "smb_message_echoes") {
        for (const m of v.message_echoes ?? []) push(m, digits(m.to), "out", null);
      } else if (ch?.field === "history") {
        for (const h of v.history ?? []) {
          for (const th of h?.threads ?? []) {
            const user = digits(th?.id);
            for (const m of th?.messages ?? []) {
              const from = digits(m.from);
              push(m, user, from && from === user ? "in" : "out", null);
            }
          }
        }
      }
    }
  }
  return out;
}

/** 一覧に出す番号（日本の番号は 090-… の形、ほかは +国番号…） */
export function formatWaPhone(waId: string): string {
  const d = digits(waId);
  if (d.startsWith("81") && d.length >= 11) {
    const local = "0" + d.slice(2);
    return local.length === 11 ? `${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7)}` : local;
  }
  return d ? `+${d}` : "";
}

export function whatsappKey(waId: string): string {
  return `whatsapp:${digits(waId)}`;
}

/** テキスト以外の種類の表示 */
export function waTypeLabel(type: string, en: boolean): string {
  const ja: Record<string, string> = { image: "［画像］", video: "［動画］", audio: "［音声］", voice: "［音声］", document: "［ファイル］", sticker: "［スタンプ］", location: "［位置情報］", contacts: "［連絡先］" };
  const eng: Record<string, string> = { image: "[Image]", video: "[Video]", audio: "[Audio]", voice: "[Voice]", document: "[File]", sticker: "[Sticker]", location: "[Location]", contacts: "[Contact]" };
  return (en ? eng[type] : ja[type]) ?? (en ? `[${type}]` : `［${type}］`);
}

/** 画面に渡す1通 */
export interface WaChatLine { dir: WaDirection; text: string; type: string; at: string }

export interface WaLeadFacts {
  waId: string;
  name?: string;
  firstAtMs: number;
  lastInMs?: number;
  lastOutMs?: number;
  /** 最初にお客さまから届いた文 */
  firstText?: string;
  /** お客さまの文をつないだもの（営業の見分け用） */
  allText: string;
  outTimes: number[];
  /** こちらから送った文（自動の返事は除く。古い順）。語尾の名前から担当を見抜く（2026-12-29） */
  outTexts: string[];
  firstInMs?: number;
}

/**
 * WhatsApp Business の自動の返事（あいさつ・不在の返事）とみなす間隔（2026-12-21 尚樹「一番最初の自動返信のところは無視してほしい」）。
 * お客さまから届いてこの秒数以内にこちらから出たものは、人が返したものとして数えない（返信済みにしない）。
 * 自動の返事は1〜3秒で出る（12/21 のテストで1秒）。人がこの速さで返すことはまれ。
 */
export const WA_AUTO_REPLY_MS = 60_000;

/** 番号ごとにまとめる（古い順の行を渡す）。お客さまから1通も届いていない番号は入れない */
export function groupWaLeads(rows: Pick<WaRow, "wa_id" | "direction" | "profile_name" | "text" | "sent_at">[]): WaLeadFacts[] {
  const by = new Map<string, WaLeadFacts>();
  for (const r of rows) {
    const at = new Date(r.sent_at).getTime();
    if (!Number.isFinite(at) || !r.wa_id) continue;
    let g = by.get(r.wa_id);
    if (!g) { g = { waId: r.wa_id, firstAtMs: at, allText: "", outTimes: [], outTexts: [] }; by.set(r.wa_id, g); }
    g.firstAtMs = Math.min(g.firstAtMs, at);
    if (r.direction === "in") {
      if (r.profile_name && !g.name) g.name = r.profile_name;
      if (g.firstInMs === undefined || at < g.firstInMs) { g.firstInMs = at; if (r.text) g.firstText = r.text; }
      else if (!g.firstText && r.text) g.firstText = r.text;
      g.lastInMs = Math.max(g.lastInMs ?? 0, at);
      if (r.text && g.allText.length < 4000) g.allText += r.text + "\n";
    } else {
      // 届いてすぐ（WA_AUTO_REPLY_MS 以内）に出たものは自動の返事なので、返信として数えない
      if (g.lastInMs !== undefined && at >= g.lastInMs && at - g.lastInMs <= WA_AUTO_REPLY_MS) continue;
      g.lastOutMs = Math.max(g.lastOutMs ?? 0, at);
      g.outTimes.push(at);
      if (r.text && g.outTexts.length < 60) g.outTexts.push(r.text);
    }
  }
  return [...by.values()].filter((g) => g.firstInMs !== undefined);
}

// ─── YCloud（WhatsApp の業者。無料プランあり）の Webhook の形（2026-12-18 尚樹「月9000円は重い」） ───
// 1回の通知に1件：{ type: "whatsapp.inbound_message.received", whatsappInboundMessage: {...} } など。
// 届いたメッセージ＝whatsapp.inbound_message.received、アプリからこちらが送ったもの＝whatsapp.smb.message.echoes／created、
// つないだときの過去のやりとり＝whatsapp.smb.history。グループ（whatsapp.group.…）は読まない。

type YMsg = AnyMsg & { wamid?: string; sendTime?: string; createTime?: string; customerProfile?: { name?: string } };

function isoOf(v: string | undefined): string {
  const t = v ? new Date(v).getTime() : NaN;
  return new Date(Number.isFinite(t) ? t : Date.now()).toISOString();
}

export function isYcloudWebhook(body: unknown): boolean {
  const t = (body as { type?: unknown } | null)?.type;
  return typeof t === "string" && t.startsWith("whatsapp.");
}

export function parseYcloudWebhook(body: unknown): WaRow[] {
  const b = body as { type?: string; whatsappInboundMessage?: YMsg; whatsappMessage?: YMsg } | null;
  const type = b?.type ?? "";
  if (!type.startsWith("whatsapp.") || type.startsWith("whatsapp.group.")) return [];
  const row = (m: YMsg | undefined, direction: WaDirection): WaRow[] => {
    if (!m) return [];
    const id = m.wamid ?? m.id;
    const waId = digits(direction === "in" ? m.from : m.to);
    if (!id || !waId) return [];
    return [{
      wa_message_id: String(id), wa_id: waId, direction,
      profile_name: direction === "in" ? ((m.customerProfile?.name ?? "").trim() || null) : null,
      message_type: m.type ?? "unknown", text: messageText(m),
      business_phone: digits(direction === "in" ? m.to : m.from) || null,
      sent_at: isoOf(m.sendTime ?? m.createTime),
    }];
  };
  if (type === "whatsapp.inbound_message.received") return row(b?.whatsappInboundMessage, "in");
  if (type === "whatsapp.smb.message.echoes" || type === "whatsapp.smb.message.created") return row(b?.whatsappMessage, "out");
  if (type === "whatsapp.smb.history") {
    // 過去のやりとり：お客さまからのものは whatsappInboundMessage、こちらからのものは whatsappMessage で来る見込み
    return [...row(b?.whatsappInboundMessage, "in"), ...row(b?.whatsappMessage, "out")];
  }
  return [];
}
