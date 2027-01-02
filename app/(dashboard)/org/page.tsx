import { getCurrentMember, getMembers } from "@/lib/members";
import { getMemberWorkInfoMap } from "@/lib/member-work-info";
import { canReception } from "@/lib/pipeline-access";
import { buildOrgChart } from "@/lib/org-chart";
import { OrgView } from "./org-view";

export const dynamic = "force-dynamic";

/**
 * 組織図（2027-01-02 尚樹）。ログインしている全員が見られる。
 * 画面に渡すのは 名前・写真・言語・エリア（都道府県だけ）。住所・電話・契約・在留資格・「エリア・時間帯」に書いた文そのものは渡さない。
 */
export default async function OrgPage() {
  const [me, members] = await Promise.all([getCurrentMember(), getMembers()]);
  const work = await getMemberWorkInfoMap(members.map((m) => m.id));
  const chart = buildOrgChart(members.map((m) => ({
    id: m.id, name: m.name, role: m.role, team: m.team, languages: m.languages, avatarUrl: m.avatarUrl, isOwner: m.isOwner,
    areas: work[m.id]?.areas,
  })));
  return <OrgView chart={chart} meId={me?.id} canEdit={canReception(me)} />;
}
