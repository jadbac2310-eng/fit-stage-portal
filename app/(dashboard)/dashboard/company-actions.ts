"use server";
import { localizeError } from "@/lib/run-action";

import { getCurrentMember } from "@/lib/members";
import { loadPastMonthStats } from "@/lib/company-month-load";
import type { PastMonthStats } from "@/lib/company-stats";

/** 戻れるのは12か月前まで（下のグラフと同じ範囲） */
const MAX_BACK = 12;

/** 「今月のFIT STAGE」の前の月の数字。ログインした人なら誰でも（今月と同じく金額は入っていない） */
export async function getCompanyMonthAction(month: string): Promise<{ ok: true; stats: PastMonthStats } | { ok: false; error: string }> {
  const me = await getCurrentMember();
  if (!me) return { ok: false, error: await localizeError("ログインが必要です") };
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: await localizeError("月が分かりませんでした") };
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  const idx = (ym: string) => { const [y, m] = ym.split("-").map(Number); return y * 12 + (m - 1); };
  const cur = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const diff = cur - idx(month);
  if (diff < 1 || diff > MAX_BACK) return { ok: false, error: await localizeError("その月は見られません") };
  try {
    return { ok: true, stats: await loadPastMonthStats(month) };
  } catch (e) {
    console.error("[company-month]", e);
    return { ok: false, error: await localizeError("読み込めませんでした。もう一度押してください") };
  }
}
