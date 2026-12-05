import { Suspense } from "react";
import { getCurrentIsAdmin } from "@/lib/members";
import { WikiAgentClient } from "./wiki-agent-client";
import { getT } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function WikiAgentPage() {
  if (!(await getCurrentIsAdmin())) {
    const t = await getT();
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <p className="text-4xl">🔒</p>
        <p className="text-sm font-semibold text-gray-600">{t("管理者のみ利用できます", "Admins only")}</p>
      </div>
    );
  }
  return (
    <Suspense>
      <WikiAgentClient />
    </Suspense>
  );
}
