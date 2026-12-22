import type { NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { loadReceiptDefaults } from "@/lib/receipts";
import { parseReceiptInput, jaDate, type ReceiptKind } from "@/lib/receipts-types";
import { ReceiptDocument } from "@/lib/receipt-pdf";
import { ISSUER, taxBreakdown } from "@/lib/invoices";
import { logActivity } from "@/lib/activity-logs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 領収書PDF（lib/receipts-types.ts）。入金の領収書は管理者と野口さん（lib/receipt-access.ts）、
 * 請求書の領収書は管理者だけ（請求書の画面は管理者だけのため）。
 */
export async function GET(req: NextRequest) {
  const member = await getCurrentMember();
  const q = req.nextUrl.searchParams;
  const kind = q.get("kind");
  const id = q.get("id");
  if ((kind !== "payment" && kind !== "invoice") || !id) return new Response("パラメータが不正です", { status: 400 });
  const allowed = kind === "invoice" ? !!member?.isAdmin : canIssueReceipt(member);
  if (!allowed) return new Response("権限がありません", { status: 403 });

  const defaults = await loadReceiptDefaults(kind as ReceiptKind, id, { month: q.get("month"), label: q.get("label"), date: q.get("d") });
  if ("error" in defaults) return new Response(defaults.error, { status: 400 });

  const input = parseReceiptInput({
    to: q.get("to"), suffix: q.get("suffix"), amount: q.get("amount"), purpose: q.get("purpose"),
    method: q.get("method"), issued: q.get("issued"),
  }, defaults);
  if (!input) return new Response("入力の値が正しくありません", { status: 400 });

  const buffer = await renderToBuffer(ReceiptDocument({
    number: defaults.number,
    issuedLabel: jaDate(input.issued),
    to: input.to,
    suffix: input.suffix,
    amount: input.amount,
    purpose: input.purpose,
    method: input.method,
    dateLabel: defaults.dateLabel,
    tax: taxBreakdown(input.amount),
    issuer: ISSUER,
  }));

  await logActivity({
    action: "create", entityType: kind === "payment" ? "payment" : "invoice", entityId: defaults.id,
    summary: `領収書を作成：${defaults.customerName}（${defaults.dateLabel}・¥${input.amount.toLocaleString("ja-JP")}）`,
  });

  const filename = `領収書_${input.issued.replace(/-/g, "")}_${defaults.customerName.replace(/[\\/:*?"<>|\s]/g, "")}.pdf`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
