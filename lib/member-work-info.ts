import { createAdminClient } from "./supabase";
import { WORK_INFO_MAX, type MemberWorkInfo } from "./member-work-info-types";

/**
 * トレーナーごとの 対応エリア・行ける時間帯・メモ（表 member_work_info。2026-12-25 尚樹）。
 * 「だれに、どこの・何時のレッスンを頼めるか」を、トレーナー一覧でパッと見るためのもの。
 * members（全員の画面に送られる）には入れない。読むのは担当者マスタの画面だけ：
 * 管理者・受付の担当（サム・野口）は全員の分、ほかの人は自分の分だけ（page.tsx で絞る）。
 * 表は RLS が有効でポリシーが無い（サーバーの管理者用のつながりだけが読める）。
 */
export type { MemberWorkInfo } from "./member-work-info-types";

type Row = { member_id: string; areas: string | null; hours: string | null; note: string | null };

export async function getMemberWorkInfoMap(memberIds: string[]): Promise<Record<string, MemberWorkInfo>> {
  if (memberIds.length === 0) return {};
  const { data, error } = await createAdminClient()
    .from("member_work_info")
    .select("member_id, areas, hours, note")
    .in("member_id", memberIds);
  // 表がまだ無い環境では、空のまま出す
  if (error) {
    console.error("[member-work-info] 読めませんでした", error.message);
    return {};
  }
  const map: Record<string, MemberWorkInfo> = {};
  for (const r of (data ?? []) as Row[]) {
    map[r.member_id] = { areas: r.areas ?? undefined, hours: r.hours ?? undefined, note: r.note ?? undefined };
  }
  return map;
}

export function readMemberWorkInfo(formData: FormData): MemberWorkInfo {
  const get = (k: keyof typeof WORK_INFO_MAX) =>
    (((formData.get(k) as string | null) ?? "").trim().replace(/[ \t]+/g, " ").slice(0, WORK_INFO_MAX[k])) || undefined;
  return { areas: get("areas"), hours: get("hours"), note: get("note") };
}

export async function saveMemberWorkInfo(memberId: string, w: MemberWorkInfo, updatedBy?: string): Promise<{ error?: string }> {
  const { error } = await createAdminClient()
    .from("member_work_info")
    .upsert({
      member_id: memberId,
      areas: w.areas ?? null,
      hours: w.hours ?? null,
      note: w.note ?? null,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy ?? null,
    });
  return error ? { error: error.message } : {};
}
