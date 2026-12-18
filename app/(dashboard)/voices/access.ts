import type { Member } from "@/lib/members";

/**
 * 「お客さまの声」（アンケートの回答）を見られる人：管理者と、「お客さまの通知」を受ける人（今は野口）。
 * トレーナーの評価も入っているので、ほかのスタッフには出さない（2026-12-18）。
 */
export function canSeeVoices(m: Pick<Member, "isAdmin" | "notifyCustomer"> | null | undefined): boolean {
  return !!m && (m.isAdmin || m.notifyCustomer === true);
}
