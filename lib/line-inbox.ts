import crypto from "crypto";
import { createAdminClient } from "./supabase";
import { isLineInboxAccount, type LineInboxAccount, type LineInboxMessage } from "./line-inbox-types";

export type { LineInboxAccount, LineInboxMessage } from "./line-inbox-types";

/**
 * お客様用の公式LINE（店舗・出張）に届いたメッセージを残す（2026-12-11）。
 *
 * 1つの公式アカウントに Webhook は1つだけなので、アカウントごとに受け口を分ける
 * （/api/line/inbox/store・/api/line/inbox/onsite）。署名の鍵とトークンもアカウントごと：
 *   店舗 LINE_STORE_CHANNEL_SECRET・LINE_STORE_CHANNEL_ACCESS_TOKEN
 *   出張 LINE_ONSITE_CHANNEL_SECRET・LINE_ONSITE_CHANNEL_ACCESS_TOKEN
 * トークンは表示名を取るためだけに使う（無くても保存はする）。返信・自動応答はしない。
 */
function envFor(account: LineInboxAccount) {
  const key = account.toUpperCase();
  return {
    secret: process.env[`LINE_${key}_CHANNEL_SECRET`],
    token:  process.env[`LINE_${key}_CHANNEL_ACCESS_TOKEN`],
  };
}

/** X-Line-Signature の確認。鍵が無ければ false（＝受け付けない） */
export function verifyInboxSignature(account: LineInboxAccount, rawBody: string, signature: string | null): boolean {
  const { secret } = envFor(account);
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export type LineInboxEvent = {
  type: string;
  webhookEventId?: string;
  timestamp?: number;
  source?: { type?: string; userId?: string };
  message?: { id?: string; type?: string; text?: string };
  deliveryContext?: { isRedelivery?: boolean };
};

async function fetchDisplayName(account: LineInboxAccount, userId: string): Promise<string | null> {
  const { token } = envFor(account);
  if (!token) return null;
  try {
    const res = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { displayName?: string };
    return body.displayName ?? null;
  } catch {
    return null;
  }
}

/** メッセージのイベントだけ保存する（友だち追加・ブロックなどは残さない）。同じ webhookEventId は1回だけ */
export async function saveInboxEvent(account: LineInboxAccount, event: LineInboxEvent): Promise<void> {
  if (event.type !== "message" || !event.message || !event.webhookEventId) return;
  const userId = event.source?.type === "user" ? event.source.userId : undefined;
  const type = event.message.type ?? "unknown";
  const displayName = userId ? await fetchDisplayName(account, userId) : null;

  const client = createAdminClient();
  const { error } = await client
    .from("line_inbox_messages")
    .upsert({
      account,
      webhook_event_id: event.webhookEventId,
      line_user_id:     userId ?? null,
      display_name:     displayName,
      message_type:     type,
      text:             type === "text" ? (event.message.text ?? null) : null,
      line_message_id:  event.message.id ?? null,
      sent_at:          new Date(event.timestamp ?? Date.now()).toISOString(),
    }, { onConflict: "webhook_event_id", ignoreDuplicates: true });
  if (error) throw error;
}

type DbRow = {
  id: string;
  account: string;
  line_user_id: string | null;
  display_name: string | null;
  message_type: string;
  text: string | null;
  sent_at: string;
};

/** 新しい順に読む（画面用。既定は直近60日・最大500件） */
export async function getInboxMessages(opts: { sinceDays?: number; limit?: number } = {}): Promise<LineInboxMessage[]> {
  const since = new Date(Date.now() - (opts.sinceDays ?? 60) * 86400_000).toISOString();
  const client = createAdminClient();
  const { data, error } = await client
    .from("line_inbox_messages")
    .select("id, account, line_user_id, display_name, message_type, text, sent_at")
    .gte("sent_at", since)
    .order("sent_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(opts.limit ?? 500);
  if (error) {
    // テーブル未作成（SQL 未適用）のときは空で耐える
    if (error.code === "42P01" || /does not exist|could not find the table/i.test(error.message)) return [];
    throw error;
  }
  return (data as DbRow[])
    .filter((r) => isLineInboxAccount(r.account))
    .map((r) => ({
      id:          r.id,
      account:     r.account as LineInboxAccount,
      lineUserId:  r.line_user_id ?? undefined,
      displayName: r.display_name ?? undefined,
      type:        r.message_type,
      text:        r.text ?? undefined,
      sentAt:      r.sent_at,
    }));
}
