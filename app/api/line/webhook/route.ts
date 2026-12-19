import { NextRequest, NextResponse } from "next/server";
import { verifyLineSignature, replyLineMessage } from "@/lib/line";
import { getMemberByLinkCode, getMemberByLineUserId, setMemberLineUserId } from "@/lib/members";
import { setKillSwitch } from "@/lib/ai-mail";
import { createAdminClient } from "@/lib/supabase";
import { logActivity } from "@/lib/activity-logs";
import { notifyAdminsByLine } from "@/lib/line-notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// LINE公式アカウントの Webhook。友だち追加＋連携コードで担当者と LINE を紐付ける。
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-line-signature");

  // 署名検証（CHANNEL_SECRET 未設定なら検証不可 → 401）
  if (!verifyLineSignature(raw, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: { events?: LineEvent[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }

  for (const event of body.events ?? []) {
    try {
      await handleEvent(event);
    } catch (e) {
      console.error("[line] webhook event 処理失敗", e);
    }
  }
  return NextResponse.json({ ok: true });
}

type LineEvent = {
  type: string;
  replyToken?: string;
  source?: { userId?: string };
  message?: { type: string; text?: string };
};

const HELP = "FIT STAGEポータルと連携します。\nポータルの「LINE通知」に表示される6桁の連携コードを、このトークに送ってください。";

async function handleEvent(event: LineEvent) {
  const userId = event.source?.userId;
  const reply = event.replyToken;

  if (event.type === "follow") {
    // 連携済みの LINE ユーザーには案内を送らない（未連携の人だけ案内）
    if (userId && (await getMemberByLineUserId(userId))) return;
    if (reply) await replyLineMessage(reply, HELP);
    return;
  }

  if (event.type === "message" && event.message?.type === "text") {
    const code = (event.message.text ?? "").trim().toUpperCase();
    if (!userId) return;

    // AIメール担当の緊急停止（2026-11-21）。代表・管理者が「停止」と送ると、AIの処理と自動送信を全部止める。
    // 再開は打ち間違いで動き出さないよう、ポータルの画面だけにしてある。
    if (/^(停止|ストップ|stop)$/i.test(code)) {
      const me = await getMemberByLineUserId(userId);
      if (me && (me.isOwner || me.isAdmin)) {
        const ok = await setKillSwitch(true, `line:${me.name}`, "LINE で「停止」").catch(() => false);
        if (reply) await replyLineMessage(reply, ok
          ? "AIメール担当を緊急停止しました。受信と保存だけ続けます（仕分け・通知・送信はしません）。\n再開はポータルの「AIメール担当」から。"
          : "停止できませんでした。ポータルの「AIメール担当」の停止ボタンを押してください。");
        return;
      }
    }

    if (!/^[A-Z0-9]{6}$/.test(code)) {
      // 連携済みの担当者が普通のメッセージを送っても自動返信しない。案内は未連携の人だけに出す。
      const linked = await getMemberByLineUserId(userId);
      if (linked) {
        await takeFullName(linked, event.message.text ?? "", reply);
        return;
      }
      if (reply) await replyLineMessage(reply, HELP);
      return;
    }

    const member = await getMemberByLinkCode(code);
    if (!member) {
      // 6文字の英字だけのフルネーム（例：ローマ字の名字）は、連携コードと見分けがつかないので、ここで受け取る
      const linked = await getMemberByLineUserId(userId);
      if (linked && (await takeFullName(linked, event.message.text ?? "", reply))) return;
      if (reply) await replyLineMessage(reply, "連携コードが見つかりませんでした。ポータルに表示されている最新のコードをご確認ください。");
      return;
    }

    // 既に別の担当者に紐づいているこの LINE ユーザーは一旦解除してから付け替える
    const existing = await getMemberByLineUserId(userId);
    if (existing && existing.id !== member.id) await setMemberLineUserId(existing.id, null);

    const ok = await setMemberLineUserId(member.id, userId);
    if (ok) {
      // 連携のあと、フルネームを送ってもらう（2026-12-19 尚樹「LINE が連携のあとフルネームを聞く」）
      await logActivity({
        action: "asked", entityType: FULL_NAME_ENTITY, entityId: member.id,
        summary: "LINE 連携のあとにフルネームを聞いた", memberId: member.id, memberName: member.name,
      });
    }
    if (reply) {
      await replyLineMessage(reply, ok
        ? `連携が完了しました。${member.name} さんとして予定の通知をお送りします。\n\n最後に、あなたのフルネーム（漢字、またはローマ字）を、このトークに送ってください。\nLINE is now connected. Please send your full name here.`
        : "連携に失敗しました。時間をおいて再度お試しください。");
    }
  }
}

/**
 * 連携のあとにフルネームを聞いていて、まだ受け取っていなければ、この文をフルネームとして受け取る。
 * 名前は担当者マスタには自動で入れない（予約・指名の名前の照合が変わるため）。管理者に LINE で知らせる。
 * 受け取ったら true。
 */
async function takeFullName(linked: { id: string; name: string }, text: string, reply?: string): Promise<boolean> {
  if (!(await isWaitingFullName(linked.id))) return false;
  const fullName = text.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!fullName) return false;
  await logActivity({
    action: "received", entityType: FULL_NAME_ENTITY, entityId: linked.id,
    summary: fullName, memberId: linked.id, memberName: linked.name,
  });
  if (reply) await replyLineMessage(reply, `ありがとうございます。フルネーム「${fullName}」を受け取りました。\nThank you. We have received your full name.`);
  await notifyAdminsByLine(
    `🪪 LINE を連携した担当者から、フルネームが届きました。\nポータルの名前：${linked.name}\n送られたフルネーム：${fullName}\n名前が違うときは、担当者マスタで直してください。`,
    { exceptMemberId: linked.id },
  );
  return true;
}

/** LINE 連携のあとのフルネームの記録（activity_logs.entity_type）。action は asked（聞いた）／received（受け取った） */
const FULL_NAME_ENTITY = "line_full_name";

/** この担当者に最後にしたのが「聞いた」で、まだ受け取っていなければ true */
async function isWaitingFullName(memberId: string): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient()
      .from("activity_logs")
      .select("action, created_at")
      .eq("entity_type", FULL_NAME_ENTITY)
      .eq("entity_id", memberId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error || !data?.length) return false;
    return data[0].action === "asked";
  } catch {
    return false;
  }
}
