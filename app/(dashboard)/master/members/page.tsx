import { getMembers, getCurrentIsAdmin, getCurrentMember } from "@/lib/members";
import { getMemberPrivateMap } from "@/lib/member-private";
import { MembersClient } from "./members-client";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const [members, isAdmin, currentMember] = await Promise.all([
    getMembers(), getCurrentIsAdmin(), getCurrentMember(),
  ]);
  // 住所・電話番号（member_private）は、管理者は全員の分、スタッフは自分の分だけを画面へ渡す（2026-12-20〜）
  const privateIds = isAdmin ? members.map((m) => m.id) : currentMember ? [currentMember.id] : [];
  const privateInfo = await getMemberPrivateMap(privateIds);
  return <MembersClient members={members} isAdmin={isAdmin} currentMemberId={currentMember?.id} privateInfo={privateInfo} />;
}
