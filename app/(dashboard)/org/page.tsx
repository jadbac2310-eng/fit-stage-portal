import { getCurrentMember, getMembers } from "@/lib/members";
import { getMemberWorkInfoMap } from "@/lib/member-work-info";
import { canReception } from "@/lib/pipeline-access";
import { buildOrgChart } from "@/lib/org-chart";
import { getOrgContacts } from "@/lib/org-contact";
import { OrgView } from "./org-view";

export const dynamic = "force-dynamic";

/**
 * 組織図（2027-01-02 尚樹）。ログインしている全員が見られる。
 * 画面に渡すのは 名前・写真・言語・エリア（都道府県だけ）。住所・電話・契約・在留資格・「エリア・時間帯」に書いた文そのものは渡さない。
 * 例外：管理者と受付の担当（サム・野口）にだけ、連絡先（LINE・電話・メール）とエリア・時間帯の文を渡す。人を押すと出る（同日 野口さんの希望）。
 */
export default async function OrgPage() {
  const [me, members] = await Promise.all([getCurrentMember(), getMembers()]);
  const work = await getMemberWorkInfoMap(members.map((m) => m.id));
  const chart = buildOrgChart(members.map((m) => ({
    id: m.id, name: m.name, role: m.role, team: m.team, languages: m.languages, avatarUrl: m.avatarUrl, isOwner: m.isOwner,
    areas: work[m.id]?.areas,
  })));
  const canEdit = canReception(me);
  const contacts = canEdit ? await getOrgContacts(members) : undefined;
  return <OrgView chart={chart} meId={me?.id} canEdit={canEdit} contacts={contacts} />;
}
