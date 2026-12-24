import { NextResponse } from "next/server";
import { createAuthClient } from "@/lib/supabase";
import { logActivity } from "@/lib/activity-logs";
import { VIEW_AS_COOKIE } from "@/lib/view-as";

export async function POST() {
  // サインアウト前に現在のユーザーを記録
  await logActivity({ action: "logout", entityType: "session", summary: "ログアウト" });
  const supabase = await createAuthClient();
  // この端末だけログアウトする（2026-12-24 尚樹「なるべくログインしっぱなしに」）。
  // 前の signOut() は「すべての端末」（scope global）で、パソコンで押すとスマホのアプリもログインし直しになっていた。
  await supabase.auth.signOut({ scope: "local" });
  const res = NextResponse.json({ ok: true });
  // 「トレーナーの見え方」を見ていたら、それもやめる
  res.cookies.delete(VIEW_AS_COOKIE);
  return res;
}
