import { NextRequest, NextResponse } from "next/server";
import { isYcloudWebhook, parseWhatsappWebhook, parseYcloudWebhook, safeEqual, verifyMetaSignature } from "@/lib/whatsapp-logic";
import { saveWhatsappRows } from "@/lib/whatsapp-inbox";
import { whatsappWebhookKey } from "@/lib/whatsapp-key";
import { createAdminClient } from "@/lib/supabase";

/** 受け口に何か届いた記録（2026-12-18 尚樹「YCloud でつないだと思うけど、つながってない？」）。
 *  届いたか・合言葉が合ったか・何件読めたかだけを残す（中身・番号・合言葉は残さない）。
 *  管理者の「WhatsApp をつなぐ」の欄に「最後に受け口に届いた」として出す。 */
const WHATSAPP_HIT_ENTITY = "whatsapp_webhook";
async function recordHit(summary: string): Promise<void> {
  try {
    await createAdminClient().from("activity_logs").insert({ action: "receive", entity_type: WHATSAPP_HIT_ENTITY, summary });
  } catch { /* 記録できなくても受け取りは続ける */ }
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * WhatsApp（会社の番号の WhatsApp Business アプリを Cloud API とつないだもの）の Webhook（2026-12-18）。
 * 業者は YCloud（無料プランあり）か 360dialog。どちらの形でも読む。
 * 届いたメッセージ・アプリからこちらが送った返信・つないだときの過去のやりとりを whatsapp_messages に残すだけ。
 * 返信・自動応答はしない（やりとりは今までどおり WhatsApp Business アプリで）。
 *
 * Meta の設定：コールバック URL＝https://（ポータル）/api/whatsapp/webhook、確認トークン＝Vercel の WHATSAPP_VERIFY_TOKEN。
 * 受け取る項目：messages・smb_message_echoes・history。
 * 確かめ方：Meta から直接なら X-Hub-Signature-256（WHATSAPP_APP_SECRET）。業者を通して回してもらうときは
 * URL の ?key=（lib/whatsapp-key.ts。管理者が新規のお客さまの画面でコピーする）。どちらも合わなければ 401 で何も残さない。
 */

/** Meta の「コールバック URL の確認」 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && safeEqual(p.get("hub.verify_token"), process.env.WHATSAPP_VERIFY_TOKEN)) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return NextResponse.json({ error: "forbidden" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const okSig = verifyMetaSignature(process.env.WHATSAPP_APP_SECRET, raw, req.headers.get("x-hub-signature-256"));
  const okKey = safeEqual(req.nextUrl.searchParams.get("key"), whatsappWebhookKey());
  if (!okSig && !okKey) {
    const hasKey = req.nextUrl.searchParams.has("key");
    await recordHit(hasKey ? "合言葉が違うので受け取らなかった（401）" : "合言葉が無いので受け取らなかった（401）");
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    await recordHit("受け取ったが、中身が読めなかった（JSON ではない）");
    return NextResponse.json({ ok: true });
  }
  try {
    // YCloud（type: "whatsapp.…"）と Meta の形（entry[].changes[]。360dialog も同じ）の両方を読む
    const yc = isYcloudWebhook(body);
    const rows = yc ? parseYcloudWebhook(body) : parseWhatsappWebhook(body);
    await saveWhatsappRows(rows);
    const kind = yc ? `YCloud（${String((body as { type?: unknown }).type ?? "").slice(0, 60)}）` : "Meta の形";
    await recordHit(`受け取った：${kind}・保存 ${rows.length}件`);
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    console.error(`[whatsapp] 保存できませんでした${code ? ` (code=${code})` : ""}`);
    await recordHit(`受け取ったが、保存できなかった${code ? `（code=${code}）` : ""}`);
    // Meta は 200 以外だと送り直すので、保存に失敗したときは 500 で送り直してもらう
    return NextResponse.json({ error: "save failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
