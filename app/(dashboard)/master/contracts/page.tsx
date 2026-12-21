import { notFound } from "next/navigation";
import { getMembers, getCurrentMember } from "@/lib/members";
import { getMemberPrivateMap } from "@/lib/member-private";
import { getMemberContracts } from "@/lib/member-contracts";
import { jstToday } from "@/lib/member-contracts-types";
import { ContractsClient, type ContractRow } from "./contracts-client";

export const dynamic = "force-dynamic";

/**
 * 契約管理（2026-12-21 尚樹）。見られるのは代表（オーナー）だけ。ほかの人には「ページがありません」と同じにする。
 * 住所・電話・口座（member_private）と、研修・インボイス（members）は、見るだけで出す（直すのは担当者マスタ）。
 */
export default async function ContractsPage() {
  const me = await getCurrentMember();
  if (!me?.isOwner) notFound();

  const members = (await getMembers()).filter((m) => !m.isOwner);
  const [{ ready, map }, priv] = await Promise.all([
    getMemberContracts(),
    getMemberPrivateMap(members.map((m) => m.id)),
  ]);
  const rows: ContractRow[] = members.map((m) => ({
    memberId: m.id,
    name: m.name,
    role: m.role,
    invoiceNumber: m.invoiceNumber,
    trainingFrom: m.trainingFrom,
    trainingUntil: m.trainingUntil,
    trainingPay: m.trainingPay,
    privateInfo: priv[m.id],
    contract: map[m.id],
  }));
  return <ContractsClient rows={rows} ready={ready} today={jstToday()} />;
}
