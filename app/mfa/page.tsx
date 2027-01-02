import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createAuthClient } from "@/lib/supabase";
import { getSessionMember, needsMfa } from "@/lib/members";
import { getLang } from "@/lib/i18n-server";
import { LangProvider } from "@/components/i18n/lang-provider";
import { LangSwitch } from "@/components/layout/lang-switch";
import { deviceOf, pendingFactorId } from "@/lib/mfa-setup";
import { MfaForm } from "./mfa-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "2段階認証｜FIT STAGE ポータル", robots: { index: false, follow: false } };

/** 2段階認証（管理者・サム・野口。lib/members.ts の needsMfa。済んだ人・要らない人はダッシュボードへ） */
export default async function MfaPage() {
  const [{ member, aal2 }, lang, h] = await Promise.all([getSessionMember(), getLang(), headers()]);
  if (!member) redirect("/login");
  if (!needsMfa(member, aal2)) redirect("/dashboard");
  const supabase = await createAuthClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.totp ?? []).find((f) => f.status === "verified");
  return (
    <LangProvider lang={lang}>
      <div className="min-h-screen bg-[#f4f5f7] flex items-start justify-center px-4 py-8">
        <div className="w-full max-w-sm">
          <div className="flex justify-end mb-2"><LangSwitch /></div>
          <div className="bg-white border border-gray-200 rounded-2xl p-5">
            <MfaForm
              name={member.name}
              factorId={verified?.id ?? null}
              pendingId={verified ? null : pendingFactorId(data?.all ?? [])}
              device={deviceOf(h.get("user-agent") ?? "")}
            />
          </div>
        </div>
      </div>
    </LangProvider>
  );
}
