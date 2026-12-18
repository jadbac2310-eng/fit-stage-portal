import { getCurrentMember } from "@/lib/members";
import { PasswordForm } from "./password-form";

export const dynamic = "force-dynamic";

/** 自分のアカウント（パスワードを変える。2026-12-18〜） */
export default async function AccountPage() {
  const me = await getCurrentMember();
  return <PasswordForm name={me?.name ?? ""} email={me?.email ?? ""} isAdmin={!!me?.isAdmin} />;
}
