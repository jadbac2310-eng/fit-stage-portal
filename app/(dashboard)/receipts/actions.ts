"use server";

import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { localizeError } from "@/lib/run-action";
import { loadReceiptDefaults } from "@/lib/receipts";
import type { ReceiptDefaults, ReceiptKind } from "@/lib/receipts-types";

/** 領収書の画面を開いたときの初期値（管理者と野口さん。lib/receipt-access.ts） */
export async function getReceiptDefaultsAction(kind: ReceiptKind, id: string): Promise<{ ok: true; data: ReceiptDefaults } | { ok: false; error: string }> {
  if (!canIssueReceipt(await getCurrentMember())) {
    return { ok: false, error: await localizeError("領収書を作れるのは、管理者と野口さんです") };
  }
  if (kind !== "trial" && kind !== "lesson") return { ok: false, error: await localizeError("パラメータが不正です") };
  const d = await loadReceiptDefaults(kind, id);
  if ("error" in d) return { ok: false, error: await localizeError(d.error) };
  return { ok: true, data: d };
}
