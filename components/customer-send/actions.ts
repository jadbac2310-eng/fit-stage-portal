"use server";

import { getCurrentMember } from "@/lib/members";

/**
 * 同意のリンクに付ける「送ったスタッフの印」（担当者の id の先頭8文字）。
 * HPの同意ボタン → ポータルの consent-webhook がこの印で担当を探し、その人と管理者にだけ LINE で知らせる
 * （2026-12-05 尚樹「同意は担当だけでいいな」）。お客様に見えるのは英数字8文字だけ。
 */
export async function getMySendCode(): Promise<string | null> {
  const me = await getCurrentMember();
  if (!me?.id) return null;
  const code = me.id.replace(/[^A-Za-z0-9]/g, "").slice(0, 8);
  return code.length >= 6 ? code : null;
}
