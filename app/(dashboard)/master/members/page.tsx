import { getCurrentIsAdmin, getCurrentMember, getMembersForViewer } from "@/lib/members";
import { getMemberPrivateMap } from "@/lib/member-private";
import { MembersClient } from "./members-client";
import { getOwnContractSummary } from "@/lib/member-contracts";
import { CONTRACT_STATUSES } from "@/lib/member-contracts-types";
import { getLang } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const [members, isAdmin, currentMember] = await Promise.all([
    getMembersForViewer(), getCurrentIsAdmin(), getCurrentMember(),
  ]);
  // 住所・電話番号（member_private）は、管理者は全員の分、スタッフは自分の分だけを画面へ渡す（2026-12-20〜）
  const privateIds = isAdmin ? members.map((m) => m.id) : currentMember ? [currentMember.id] : [];
  const privateInfo = await getMemberPrivateMap(privateIds);
  // 本人には、自分の契約の「状態」と「足りない情報」だけを見せる（契約管理。2026-12-21。代表は契約管理の画面で見る）
  const [own, lang] = await Promise.all([
    currentMember && !currentMember.isOwner ? getOwnContractSummary(currentMember.id) : Promise.resolve(undefined),
    getLang(),
  ]);
  const en = lang === "en";
  const st = own ? CONTRACT_STATUSES.find((s) => s.value === own.status) : undefined;
  return (
    <>
      {own && st && (
        <div className="px-4 md:px-6 pt-4 max-w-2xl mx-auto">
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm">
            <p className="font-bold text-gray-900">{en ? "Your contract" : "あなたの契約"}：{en ? st.en : st.label}</p>
            {own.missingInfo && (
              <p className="mt-1 text-amber-800 whitespace-pre-wrap [overflow-wrap:anywhere]">
                {en ? "Still needed: " : "足りない情報："}{own.missingInfo}
              </p>
            )}
          </div>
        </div>
      )}
      <MembersClient members={members} isAdmin={isAdmin} currentMemberId={currentMember?.id} privateInfo={privateInfo} />
    </>
  );
}
