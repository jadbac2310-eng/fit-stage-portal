import { NextRequest, NextResponse } from "next/server";
import { isLineInboxAccount } from "@/lib/line-inbox-types";
import { verifyInboxSignature, saveInboxEvent, type LineInboxEvent } from "@/lib/line-inbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * お客様用の公式LINE（店舗・出張）の Webhook（2026-12-11）。届いたメッセージを line_inbox_messages に残すだけ。
 * 返信・自動応答はしない（お客様とのやりとりは今までどおり LINE のアプリで）。
 * LINE Developers の Webhook URL：https://（ポータル）/api/line/inbox/store、出張は …/onsite。
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ account: string }> }) {
  const { account } = await ctx.params;
  if (!isLineInboxAccount(account)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const raw = await req.text();
  if (!verifyInboxSignature(account, raw, req.headers.get("x-line-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: { events?: LineInboxEvent[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }

  for (const event of body.events ?? []) {
    try {
      await saveInboxEvent(account, event);
    } catch (e) {
      console.error(`[line-inbox:${account}] 保存失敗`, e);
    }
  }
  return NextResponse.json({ ok: true });
}
