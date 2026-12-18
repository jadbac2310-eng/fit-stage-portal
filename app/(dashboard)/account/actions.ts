"use server";

import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase";
import { getCurrentMember } from "@/lib/members";
import { passwordProblem } from "@/lib/password-rules";
import { localizeError } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";

/**
 * 自分のパスワードを自分で変える（2026-12-18 尚樹「パスワードのセキュリティ上げる」→「やって」）。
 * 今のパスワードを確かめてから変える。新しいパスワードは12文字以上（lib/password-rules.ts）。
 */
export async function changeMyPasswordAction(current: string, next: string, confirm: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me?.email || !me.authUserId) return { ok: false, error: await localizeError("ログインし直してください") };
  if (next !== confirm) return { ok: false, error: await localizeError("新しいパスワードが一致しません") };
  if (next === current) return { ok: false, error: await localizeError("今のパスワードと同じです") };
  const problem = passwordProblem(next, me.email);
  if (problem) return { ok: false, error: await localizeError(problem) };

  // 今のパスワードを確かめる（この画面の外のログインには影響しない使い捨ての接続で）
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signErr } = await check.auth.signInWithPassword({ email: me.email, password: current });
  if (signErr) return { ok: false, error: await localizeError("今のパスワードが正しくありません") };
  await check.auth.signOut({ scope: "local" }).catch(() => {});

  const { error } = await createAdminClient().auth.admin.updateUserById(me.authUserId, { password: next });
  if (error) return { ok: false, error: `変えられませんでした：${error.message}` };
  await logActivity({ action: "update", entityType: "member", entityId: me.id, summary: "自分のパスワードを変更", memberId: me.id, memberName: me.name }).catch(() => {});
  return { ok: true };
}
