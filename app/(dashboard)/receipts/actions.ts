"use server";

import { requireAdmin } from "@/lib/members";
import { localizeError } from "@/lib/run-action";
import { loadReceiptDefaults } from "@/lib/receipts";
import type { ReceiptDefaults, ReceiptKind } from "@/lib/receipts-types";

/** 領収書の画面を開いたときの初期値（管理者だけ） */
export async function getReceiptDefaultsAction(kind: ReceiptKind, id: string): Promise<{ ok: true; data: ReceiptDefaults } | { ok: false; error: string }> {
  try {
    await requireAdmin();
  } catch {
    return { ok: false, error: await localizeError("管理者のみ操作できます") };
  }
  if (kind !== "trial" && kind !== "lesson") return { ok: false, error: await localizeError("パラメータが不正です") };
  const d = await loadReceiptDefaults(kind, id);
  if ("error" in d) return { ok: false, error: await localizeError(d.error) };
  return { ok: true, data: d };
}
