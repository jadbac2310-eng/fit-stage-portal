/**
 * トレーナー応募・新規のお客さま（/recruits・/leads）を「直せる」人（2026-12-17 尚樹「全員に見れるようにしていい。
 * 操作できるのはサムと（野口）愛美だけ。みんなは見るだけ」）。管理者（代表など）はいつでも直せる。
 * ほかのスタッフは見るだけ（状況・連絡・面談の日時・メモ・手で足す は押せない。「更新」は誰でも押せる）。
 * 人を足す・外すときは、担当者マスタ（members）の id をここに足す。
 */
export const PIPELINE_EDITOR_IDS: readonly string[] = [
  "cf37ac25-d239-4173-9a99-d9b4791dd483", // Ancora Samuel（サム）
  "f8f24131-e149-47bb-99d1-cff42d8f9640", // 野口愛美
];

export function canEditPipeline(member: { id: string; isAdmin?: boolean } | null | undefined): boolean {
  if (!member) return false;
  return !!member.isAdmin || PIPELINE_EDITOR_IDS.includes(member.id);
}
