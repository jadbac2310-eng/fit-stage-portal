import { NextRequest, NextResponse } from "next/server";
import { createAuthClient } from "@/lib/supabase";
import { getMemberByEmail } from "@/lib/members";
import { logActivity } from "@/lib/activity-logs";
import { portalStateOf } from "@/lib/portal-gate";
import { isLoginBlocked, recordLoginFailure, clearLoginFailures } from "@/lib/login-attempts";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const body = await request.json().catch(() => ({}));
  const { email, password } = body as { email?: string; password?: string };
  // 失敗の回数は表で数える（lib/login-attempts.ts。2026-12-18〜）
  if (await isLoginBlocked(ip, email ?? "").catch(() => false)) {
    return NextResponse.json(
      { error: "ログイン試行回数が上限に達しました。15分後に再試行してください。" },
      { status: 429 }
    );
  }

  if (!email || !password) {
    return NextResponse.json({ error: "メールアドレスとパスワードを入力してください" }, { status: 400 });
  }

  const supabase = await createAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    await recordLoginFailure(ip, email).catch(() => {});
    return NextResponse.json(
      { error: "メールアドレスまたはパスワードが正しくありません" },
      { status: 401 }
    );
  }

  // 担当者として登録のないアカウントは入れない（2027-01-01。lib/portal-gate.ts）
  if (!portalStateOf(data.user?.app_metadata)) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return NextResponse.json({ error: "このアカウントは、ポータルに登録されていません" }, { status: 403 });
  }

  await clearLoginFailures(ip).catch(() => {});

  // ログイン履歴を記録（失敗してもログインは継続）
  const member = await getMemberByEmail(email);
  await logActivity({
    action: "login",
    entityType: "session",
    summary: "ログイン",
    memberId: member?.id,
    memberName: member?.name ?? email,
    ip,
    userAgent: request.headers.get("user-agent") ?? undefined,
  });

  return NextResponse.json({ ok: true });
}
