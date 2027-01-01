import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionMember } from "@/lib/members";
import { getPortalState } from "@/lib/portal-state";
import { getLang } from "@/lib/i18n-server";
import { LangProvider } from "@/components/i18n/lang-provider";
import { LangSwitch } from "@/components/layout/lang-switch";
import { FirstPasswordForm } from "./first-password-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "パスワードを決める｜FIT STAGE ポータル", robots: { index: false, follow: false } };

/** 最初のパスワード（123456 など）で入った人が、自分のパスワードを決める画面（2027-01-01。lib/portal-gate.ts） */
export default async function FirstPasswordPage() {
  const [{ member }, lang] = await Promise.all([getSessionMember(), getLang()]);
  if (!member?.authUserId) redirect("/login");
  if ((await getPortalState(member.authUserId)) !== "must_set") redirect("/dashboard");
  return (
    <LangProvider lang={lang}>
      <div className="min-h-screen bg-[#f4f5f7] flex items-start justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="flex justify-end mb-2"><LangSwitch /></div>
          <div className="bg-white border border-gray-200 rounded-2xl p-6">
            <FirstPasswordForm name={member.name} email={member.email ?? ""} />
          </div>
        </div>
      </div>
    </LangProvider>
  );
}
