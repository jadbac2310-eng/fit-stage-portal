import type { NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentMember } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { loadReceiptDefaults } from "@/lib/receipts";
import { parseReceiptInput, jaDate, jstToday, type ReceiptKind } from "@/lib/receipts-types";
import { ReceiptDocument } from "@/lib/receipt-pdf";
import { ISSUER, taxBreakdown } from "@/lib/invoices";
import { logActivity } from "@/lib/activity-logs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 1回分の領収書PDF（管理者と野口さん。lib/receipt-access.ts） */
export async function GET(req: NextRequest) {
  const member = await getCurrentMember();
  if (!canIssueReceipt(member)) return new Response("権限がありません", { status: 403 });

  const q = req.nextUrl.searchParams;
  const kind = q.get("kind");
  const id = q.get("id");
  if ((kind !== "trial" && kind !== "lesson") || !id) return new Response("パラメータが不正です", { status: 400 });

  const defaults = await loadReceiptDefaults(kind as ReceiptKind, id);
  if ("error" in defaults) return new Response(defaults.error, { status: 400 });

  const input = parseReceiptInput({
    to: q.get("to"), suffix: q.get("suffix"), amount: q.get("amount"), purpose: q.get("purpose"),
    method: q.get("method"), issued: q.get("issued"),
  }, defaults);
  if (!input) return new Response("入力の値が正しくありません", { status: 400 });

  const serviceYmd = jstToday(new Date(defaults.serviceDate));
  const buffer = await renderToBuffer(ReceiptDocument({
    number: defaults.number,
    issuedLabel: jaDate(input.issued),
    to: input.to,
    suffix: input.suffix,
    amount: input.amount,
    purpose: input.purpose,
    method: input.method,
    serviceDateLabel: jaDate(serviceYmd),
    tax: taxBreakdown(input.amount),
    issuer: ISSUER,
  }));

  await logActivity({
    action: "create", entityType: kind === "trial" ? "trial_lesson" : "lesson", entityId: id,
    summary: `領収書を作成：${defaults.customerName}（${jaDate(serviceYmd)}・¥${input.amount.toLocaleString("ja-JP")}）`,
  });

  const filename = `領収書_${serviceYmd.replace(/-/g, "")}_${defaults.customerName.replace(/[\\/:*?"<>|\s]/g, "")}.pdf`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
