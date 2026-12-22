"use server";

import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { localizeError } from "@/lib/run-action";
import { loadReceiptDefaults } from "@/lib/receipts";
import type { ReceiptDefaults, ReceiptKind } from "@/lib/receipts-types";

/** 領収書の画面を開いたときの初期値（入金は管理者と野口さん、請求書は管理者だけ） */
export async function getReceiptDefaultsAction(
  kind: ReceiptKind, id: string, opts: { month?: string; label?: string; date?: string } = {},
): Promise<{ ok: true; data: ReceiptDefaults } | { ok: false; error: string }> {
  if (kind !== "payment" && kind !== "invoice") return { ok: false, error: await localizeError("パラメータが不正です") };
  const me = await getCurrentMember();
  const allowed = kind === "invoice" ? !!me?.isAdmin : canIssueReceipt(me);
  if (!allowed) return { ok: false, error: await localizeError("領収書を作れるのは、管理者と野口さんです") };
  const d = await loadReceiptDefaults(kind, id, opts);
  if ("error" in d) return { ok: false, error: await localizeError(d.error) };
  return { ok: true, data: d };
}
