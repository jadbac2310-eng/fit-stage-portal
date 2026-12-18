import { createAdminClient } from "./supabase";
import type { WaRow } from "./whatsapp-logic";

/**
 * WhatsApp のメッセージを残す・読む（2026-12-18）。表は whatsapp_messages（20261218000001_whatsapp_messages.sql）。
 * 表が無いあいだは、読むと空・書くと何もしない（受け口・画面を止めない）。
 */
const TABLE = "whatsapp_messages";

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|could not find the table/i.test(error.message ?? "");
}

export async function saveWhatsappRows(rows: WaRow[]): Promise<void> {
  if (rows.length === 0) return;
  const db = createAdminClient();
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(TABLE).upsert(rows.slice(i, i + 200), { onConflict: "wa_message_id", ignoreDuplicates: true });
    if (error) {
      if (isMissingTable(error)) return;
      throw error;
    }
  }
}

export type WaStored = Pick<WaRow, "wa_id" | "direction" | "profile_name" | "message_type" | "text" | "sent_at">;

/** 直近 sinceDays 日の分を古い順に */
export async function getWhatsappMessages(opts: { sinceDays: number; limit?: number }): Promise<WaStored[]> {
  const db = createAdminClient();
  const since = new Date(Date.now() - opts.sinceDays * 86400_000).toISOString();
  const { data, error } = await db.from(TABLE)
    .select("wa_id, direction, profile_name, message_type, text, sent_at")
    .gte("sent_at", since).order("sent_at", { ascending: false }).limit(opts.limit ?? 3000);
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return ((data ?? []) as WaStored[]).reverse();
}
