import { notFound } from "next/navigation";
import { getMembers, getCurrentMember } from "@/lib/members";
import { getMemberPrivateMap } from "@/lib/member-private";
import { getMemberContracts } from "@/lib/member-contracts";
import { getContractFilesMap } from "@/lib/member-contract-files";
import { contractListRows, jstToday } from "@/lib/member-contracts-types";
import { canSeeContractList } from "@/lib/pipeline-access";
import { ContractsClient, type ContractRow } from "./contracts-client";
import { ContractsList } from "./contracts-list";

export const dynamic = "force-dynamic";

/**
 * 契約管理（2026-12-21 尚樹）。全部を見て直せるのは代表（オーナー）だけ。サム・野口には一覧だけ（2027-01-02）。ほかの人には「ページがありません」と同じにする。
 * 住所・電話・口座（member_private）と、研修・インボイス（members）は、見るだけで出す（直すのは担当者マスタ）。
 */
export default async function ContractsPage() {
  const me = await getCurrentMember();
  if (!me || !canSeeContractList(me)) notFound();

  const members = (await getMembers()).filter((m) => !m.isOwner);

  // サム・野口：一覧だけ。住所・口座・個別条件・PDF は読みもしない
  if (!me.isOwner) {
    const { map } = await getMemberContracts();
    return <ContractsList rows={contractListRows(members, map)} />;
  }

  const [{ ready, map }, priv, files] = await Promise.all([
    getMemberContracts(),
    getMemberPrivateMap(members.map((m) => m.id)),
    getContractFilesMap(),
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
    files: files.map[m.id] ?? [],
  }));
  return <ContractsClient rows={rows} ready={ready} filesReady={files.ready} today={jstToday()} />;
}
