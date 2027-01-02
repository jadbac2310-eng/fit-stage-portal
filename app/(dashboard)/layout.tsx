import { canSeeContractList } from "@/lib/pipeline-access";
import { DrawerLayout } from "@/components/layout/drawer-layout";
import { getCurrentMember, getSessionMember, needsMfa, getRealMember, getViewAs, getMembers } from "@/lib/members";
import { ViewAsBar, type ViewAsInfo } from "@/components/layout/view-as";
import { canIssueReceipt } from "@/lib/receipt-access";
import { redirect } from "next/navigation";
import { DeployGuard } from "@/components/layout/deploy-guard";
import { LangProvider } from "@/components/i18n/lang-provider";
import { getLang } from "@/lib/i18n-server";
import { dateLocale } from "@/lib/i18n";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [currentMember, lang] = await Promise.all([getCurrentMember(), getLang()]);
  // 2段階認証が要る人（管理者・サム・野口）でまだなら、先に /mfa へ（lib/members.ts の needsMfa）
  if (!currentMember) {
    const s = await getSessionMember();
    if (s.mustSet) redirect("/first-password");
    if (needsMfa(s.member, s.aal2)) redirect("/mfa");
  }
  // 「トレーナーの見え方で見る」（代表だけ。lib/view-as.ts）
  const [real, va] = await Promise.all([getRealMember(), getViewAs()]);
  const viewAs: ViewAsInfo | undefined = real?.isOwner
    ? {
        options: (await getMembers()).filter((m) => m.id !== real.id).map((m) => ({ id: m.id, name: m.name })),
        currentId: va?.target.id,
        currentName: va?.target.name,
      }
    : undefined;
  // 上の帯に出す今日の日付（日本時間）。端末側で作ると、サーバーと日付がずれる時間帯がある
  const todayLabel = new Date().toLocaleDateString(dateLocale(lang), {
    year: "numeric", month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Tokyo",
  });

  return (
    <LangProvider lang={lang}>
    <DrawerLayout
      userName={currentMember?.name}
      avatarUrl={currentMember?.avatarUrl}
      isAdmin={currentMember?.isAdmin ?? false}
      canContracts={canSeeContractList(currentMember)}
      canReceipt={canIssueReceipt(currentMember)}
      todayLabel={todayLabel}
      viewAs={viewAs}
    >
      {viewAs?.currentId && <ViewAsBar info={viewAs} />}
      {children}
      {/* ポータルを新しくした直後に、古い画面のまま保存して英語のエラーが出るのを防ぐ */}
      <DeployGuard />
    </DrawerLayout>
    </LangProvider>
  );
}
