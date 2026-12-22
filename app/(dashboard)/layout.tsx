import { DrawerLayout } from "@/components/layout/drawer-layout";
import { getCurrentMember, getSessionMember, needsMfa } from "@/lib/members";
import { canIssueReceipt } from "@/lib/receipt-access";
import { redirect } from "next/navigation";
import { DeployGuard } from "@/components/layout/deploy-guard";
import { LangProvider } from "@/components/i18n/lang-provider";
import { getLang } from "@/lib/i18n-server";
import { dateLocale } from "@/lib/i18n";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [currentMember, lang] = await Promise.all([getCurrentMember(), getLang()]);
  // 管理者で2段階認証がまだなら、先に /mfa へ（lib/members.ts の needsMfa）
  if (!currentMember) {
    const s = await getSessionMember();
    if (needsMfa(s.member, s.aal2)) redirect("/mfa");
  }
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
      isOwner={currentMember?.isOwner ?? false}
      canReceipt={canIssueReceipt(currentMember)}
      todayLabel={todayLabel}
    >
      {children}
      {/* ポータルを新しくした直後に、古い画面のまま保存して英語のエラーが出るのを防ぐ */}
      <DeployGuard />
    </DrawerLayout>
    </LangProvider>
  );
}
