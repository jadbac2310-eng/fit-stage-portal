import { createAdminClient } from "./supabase";
import { canReception } from "./pipeline-access";
import { portalStateOf, type PortalState } from "./portal-gate";

/** ログイン用アカウントの印（lib/portal-gate.ts）の読み書き。サーバーだけ */

/** その人に付ける印。管理者と受付の担当（サム・野口）は2段階認証が要る */
export function portalStateFor(m: { id: string; isAdmin: boolean }): PortalState {
  return m.isAdmin ? "admin" : canReception(m) ? "staff_mfa" : "staff";
}

/** いまの印（ログインの情報は最大1時間前のものなので、決め手になる所ではこちらを読む） */
export async function getPortalState(authUserId: string): Promise<PortalState | undefined> {
  const { data, error } = await createAdminClient().auth.admin.getUserById(authUserId);
  if (error || !data.user) return undefined;
  return portalStateOf(data.user.app_metadata);
}

/** 担当者・管理者の印を、担当者マスタに合わせる。最初のパスワードのままの人（must_set）は変えない */
export async function syncPortalState(authUserId: string, member: { id: string; isAdmin: boolean }): Promise<void> {
  const want = portalStateFor(member);
  const now = await getPortalState(authUserId);
  if (now === want || now === "must_set") return;
  const { error } = await createAdminClient().auth.admin.updateUserById(authUserId, { app_metadata: { portal: want } });
  if (error) console.error("[portal-state] 印を変えられませんでした", error.message);
}
