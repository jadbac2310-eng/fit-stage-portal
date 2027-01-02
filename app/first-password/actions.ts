"use server";

import { createClient } from "@supabase/supabase-js";
import { createAdminClient, createAuthClient } from "@/lib/supabase";
import { getSessionMember } from "@/lib/members";
import { getPortalState, portalStateFor } from "@/lib/portal-state";
import { passwordProblem } from "@/lib/password-rules";
import { localizeError } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";

/**
 * 最初のパスワードのままの人が、自分のパスワードを決める（2027-01-01）。
 * 使えるのは、印が must_set の人だけ（ふだんのパスワードの変更は /account。今のパスワードを確かめる）。
 */
export async function setFirstPasswordAction(next: string, confirm: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { member } = await getSessionMember();
  if (!member?.authUserId) return { ok: false, error: await localizeError("ログインし直してください") };
  if ((await getPortalState(member.authUserId)) !== "must_set") return { ok: false, error: await localizeError("もうパスワードは決まっています。画面を読み込み直してください") };
  if (next !== confirm) return { ok: false, error: await localizeError("新しいパスワードが一致しません") };

  const admin = createAdminClient();
  const { data: u } = await admin.auth.admin.getUserById(member.authUserId);
  const email = u?.user?.email;
  if (!email) return { ok: false, error: await localizeError("ログインし直してください") };
  const problem = passwordProblem(next, email);
  if (problem) return { ok: false, error: await localizeError(problem) };

  // 最初のパスワードと同じものは断る（この画面の外のログインには影響しない使い捨ての接続で確かめる）
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const same = await check.auth.signInWithPassword({ email, password: next });
  if (!same.error) {
    await check.auth.signOut({ scope: "local" }).catch(() => {});
    return { ok: false, error: await localizeError("今のパスワードと同じです") };
  }

  const { error } = await admin.auth.admin.updateUserById(member.authUserId, {
    password: next,
    app_metadata: { portal: portalStateFor(member) },
  });
  if (error) {
    console.error("[first-password] 決められませんでした", error.message);
    return { ok: false, error: await localizeError("パスワードを決められませんでした。時間をおいて、もう一度お試しください") };
  }
  await logActivity({ action: "update", entityType: "member", entityId: member.id, summary: "自分のパスワードを決めた（最初のパスワードから）", memberId: member.id, memberName: member.name }).catch(() => {});

  // パスワードを変えると前のログインは切れるので、この端末は新しいパスワードで入り直しておく
  const supabase = await createAuthClient();
  await supabase.auth.signInWithPassword({ email, password: next }).catch(() => {});
  return { ok: true };
}
