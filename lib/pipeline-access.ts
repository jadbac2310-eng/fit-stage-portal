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

/**
 * メールの文から担当を見抜くときの呼び名（2026-12-29。lib/pipeline-owner.ts）。担当者マスタの名前だけでは当たらない呼び方を足す。
 * 人を足す・呼び名が変わったら、ここを直す。
 */
export const OWNER_ALIASES: Readonly<Record<string, readonly string[]>> = {
  "cf37ac25-d239-4173-9a99-d9b4791dd483": ["Sam", "サム"],
  "f8f24131-e149-47bb-99d1-cff42d8f9640": ["Aimi", "あいみ"],
};

/**
 * 受付の担当（サム・野口）。2026-12-21 尚樹「サムとあいみは会社のこといろいろしてもらうので、ある程度の編集の権限を与えたい」。
 * トレーナー応募・新規のお客さまに加えて、顧客の編集（連絡先・状況など。単価・請求・区分は管理者だけ）、
 * 体験レッスンの編集（金額・料金区分は管理者だけ）、同意の記録を消す、ができる。お金の画面（請求書・入金・歩合）は今までどおり管理者だけ。
 */
export function canReception(member: { id: string; isAdmin?: boolean } | null | undefined): boolean {
  return canEditPipeline(member);
}

/**
 * 契約管理（/master/contracts）の一覧を見られる人：代表と、サム・野口（2027-01-02 尚樹）。
 * ほかの管理者には出さない（2026-12-21 の決まりのまま）。全部を見る・直す・PDF を開くのは代表だけ（isOwner で見る）。
 */
export function canSeeContractList(member: { id: string; isOwner?: boolean } | null | undefined): boolean {
  return !!member && (!!member.isOwner || PIPELINE_EDITOR_IDS.includes(member.id));
}

export function canEditPipeline(member: { id: string; isAdmin?: boolean } | null | undefined): boolean {
  if (!member) return false;
  return !!member.isAdmin || PIPELINE_EDITOR_IDS.includes(member.id);
}
