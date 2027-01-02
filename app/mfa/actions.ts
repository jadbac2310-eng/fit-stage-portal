"use server";

import { createAuthClient } from "@/lib/supabase";
import { getSessionMember, mfaRequiredFor } from "@/lib/members";
import { localizeError } from "@/lib/run-action";
import { logActivity } from "@/lib/activity-logs";

/**
 * 2段階認証（2026-12-18〜管理者、2027-01-02〜サム・野口も）。認証アプリ（Google Authenticator など）の6桁の数字。
 * 1) はじめて：startEnrollAction で登録用のキーを出す → verifyCodeAction で1回入れると登録が済む
 * 2) 2回目から：verifyCodeAction で6桁を入れる
 * 認証アプリを失くしたら、管理者が「トレーナー・スタッフ」の画面から「2段階認証をやり直す」を押す。
 */

export async function startEnrollAction(): Promise<{ ok: true; factorId: string; qr: string; secret: string; uri: string } | { ok: false; error: string }> {
  const { member } = await getSessionMember();
  if (!member || !mfaRequiredFor(member)) return { ok: false, error: await localizeError("ログインし直してください") };
  const supabase = await createAuthClient();
  // 途中でやめた登録（まだ確かめていないもの）が残っていると新しく作れないので、先に消す
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.factor_type === "totp" && f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `FIT STAGE ${Date.now()}`, issuer: "FIT STAGE" });
  if (error || !data) {
    console.error("[mfa] 始められませんでした", error?.message);
    return { ok: false, error: await localizeError("設定を始められませんでした。時間をおいて、もう一度お試しください") };
  }
  return { ok: true, factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
}

export async function verifyCodeAction(factorId: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { member } = await getSessionMember();
  if (!member) return { ok: false, error: await localizeError("ログインし直してください") };
  const c = (code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return { ok: false, error: await localizeError("6桁の数字を入れてください") };
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: c });
  if (error) return { ok: false, error: await localizeError("数字が合いませんでした。数字は30秒ごとに変わります。アプリに今出ている数字を入れてください") };
  await logActivity({ action: "login", entityType: "session", summary: "2段階認証", memberId: member.id, memberName: member.name }).catch(() => {});
  return { ok: true };
}
