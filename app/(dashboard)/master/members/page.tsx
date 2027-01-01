import { getCurrentIsAdmin, getCurrentMember, getMembersForViewer } from "@/lib/members";
import { getMemberPrivateMap } from "@/lib/member-private";
import { getMemberWorkInfoMap } from "@/lib/member-work-info";
import { cityOf, type MemberQuickInfo } from "@/lib/member-work-info-types";
import { canReception } from "@/lib/pipeline-access";
import { getMemberContracts } from "@/lib/member-contracts";
import { MembersClient } from "./members-client";
import { getOwnContractSummary } from "@/lib/member-contracts";
import { getOwnContractFiles } from "@/lib/member-contract-files";
import { OwnContractFiles } from "@/components/own-contract-files";
import { CONTRACT_STATUSES } from "@/lib/member-contracts-types";
import { getLang } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const [members, isAdmin, currentMember] = await Promise.all([
    getMembersForViewer(), getCurrentIsAdmin(), getCurrentMember(),
  ]);
  // 住所・電話番号（member_private）は、管理者は全員の分、スタッフは自分の分だけを画面へ渡す（2026-12-20〜）
  const privateIds = isAdmin ? members.map((m) => m.id) : currentMember ? [currentMember.id] : [];
  // エリア・時間帯・住まい（市区町村まで）の早見（2026-12-25）。管理者と受付の担当（サム・野口）は全員の分、ほかの人は自分の分だけ。
  // 住所そのものは受付の担当へ渡さない（ここで市区町村までに切ってから渡す）。在留資格は代表にだけ。
  const canSeeQuick = isAdmin || canReception(currentMember);
  const quickIds = canSeeQuick ? members.map((m) => m.id) : currentMember ? [currentMember.id] : [];
  const [privateInfo, workInfo, allPrivate, contracts] = await Promise.all([
    getMemberPrivateMap(privateIds),
    getMemberWorkInfoMap(quickIds),
    canSeeQuick && !isAdmin ? getMemberPrivateMap(quickIds) : Promise.resolve(undefined),
    currentMember?.isOwner ? getMemberContracts() : Promise.resolve(undefined),
  ]);
  const quickInfo: Record<string, MemberQuickInfo> = {};
  for (const id of quickIds) {
    const c = contracts?.map[id];
    const visa = c && c.nationality !== "japanese" && (c.residenceStatus || c.residenceExpiry)
      ? [c.residenceStatus, c.residenceExpiry ? `${c.residenceExpiry.replace(/-/g, "/")} まで` : ""].filter(Boolean).join("・")
      : undefined;
    quickInfo[id] = {
      ...workInfo[id],
      livesIn: cityOf((allPrivate ?? privateInfo)[id]?.address),
      visa,
    };
  }
  // 本人には、自分の契約の「状態」と「足りない情報」だけを見せる（契約管理。2026-12-21。代表は契約管理の画面で見る）
  const [own, lang] = await Promise.all([
    currentMember && !currentMember.isOwner ? getOwnContractSummary(currentMember.id) : Promise.resolve(undefined),
    getLang(),
  ]);
  // 契約書の PDF は、締結済みの本人にだけ（自分の分だけ。2027-01-01）
  const ownFiles = own && currentMember ? await getOwnContractFiles(currentMember.id, own.status) : [];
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
            <OwnContractFiles files={ownFiles} en={en} />
          </div>
        </div>
      )}
      <MembersClient members={members} isAdmin={isAdmin} currentMemberId={currentMember?.id} privateInfo={privateInfo} quickInfo={quickInfo} canSeeQuick={canSeeQuick} />
    </>
  );
}
