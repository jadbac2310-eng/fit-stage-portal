import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createAuthClient } from "@/lib/supabase";
import { getSessionMember, needsMfa } from "@/lib/members";
import { MfaForm } from "./mfa-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "2段階認証｜FIT STAGE ポータル", robots: { index: false, follow: false } };

/** 管理者の2段階認証（lib/members.ts の needsMfa。済んだ人・管理者でない人はダッシュボードへ） */
export default async function MfaPage() {
  const { member, aal2 } = await getSessionMember();
  if (!member) redirect("/login");
  if (!needsMfa(member, aal2)) redirect("/dashboard");
  const supabase = await createAuthClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = (data?.totp ?? []).find((f) => f.status === "verified");
  return (
    <div className="min-h-screen bg-[#f4f5f7] flex items-start justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
        <h1 className="text-lg font-bold">2段階認証</h1>
        <MfaForm name={member.name} factorId={verified?.id ?? null} />
      </div>
    </div>
  );
}
