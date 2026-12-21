import { cache } from "react";
import { createAdminClient } from "./supabase";
import {
  type RoleContext, type ActivityRow, emptyRoleContext, settingsFromRows, buildRoleAggregates, jstMonth,
} from "./commission-roles";

/**
 * 2027年1月からの報酬の計算に要るもの（lib/commission-roles.ts の RoleContext）を DB から作る。
 * 表がまだ無いとき（SQL を流す前）は、割合は既定の数字・獲得者や調整担当は無しで返す（エラーにしない）。
 */

const PAGE = 1000;

async function readAll<T>(
  run: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await run(from, from + PAGE - 1);
    if (error) return null;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

export const getRoleContext = cache(async (): Promise<RoleContext> => {
  const sb = createAdminClient();

  const [settingsRes, acqRes, coordRes, minRes, lessons, trials] = await Promise.all([
    sb.from("commission_settings").select("key, value"),
    sb.from("customers").select("id, acquirer_member_id").not("acquirer_member_id", "is", null),
    sb.from("customer_coordinators").select("customer_id, member_id, start_month"),
    sb.from("members").select("id, coordinator_min_own_lessons").not("coordinator_min_own_lessons", "is", null),
    readAll<{ customer_id: string; trainer_member_id: string | null; scheduled_at: string }>((a, b) =>
      sb.from("lessons").select("customer_id, trainer_member_id, scheduled_at")
        .in("status", ["completed", "cancelled_same_day"]).order("scheduled_at").range(a, b)),
    readAll<{ customer_id: string; pair_customer_id: string | null; trainer_member_id: string | null; scheduled_at: string }>((a, b) =>
      sb.from("trial_lessons").select("customer_id, pair_customer_id, trainer_member_id, scheduled_at")
        .eq("status", "completed").order("scheduled_at").range(a, b)),
  ]);

  const ctx = emptyRoleContext(settingsFromRows(settingsRes.error ? [] : (settingsRes.data ?? [])));

  if (!acqRes.error) {
    for (const r of acqRes.data ?? []) if (r.acquirer_member_id) ctx.acquirerByCustomer[r.id] = r.acquirer_member_id;
  }
  if (!coordRes.error) {
    ctx.coordinators = (coordRes.data ?? []).map((r) => ({
      customerId: r.customer_id, memberId: r.member_id ?? null, startMonth: String(r.start_month).slice(0, 7),
    }));
  }
  if (!minRes.error) {
    for (const r of minRes.data ?? []) {
      if (r.coordinator_min_own_lessons != null) ctx.coordMinByMember[r.id] = Number(r.coordinator_min_own_lessons);
    }
  }

  const rows: ActivityRow[] = [
    ...(lessons ?? []).map((l) => ({ customerId: l.customer_id, trainerMemberId: l.trainer_member_id, scheduledAt: l.scheduled_at, kind: "lesson" as const })),
    ...(trials ?? []).map((t) => ({ customerId: t.customer_id, pairCustomerId: t.pair_customer_id, trainerMemberId: t.trainer_member_id, scheduledAt: t.scheduled_at, kind: "trial" as const })),
  ];
  Object.assign(ctx, buildRoleAggregates(rows, ctx.coordinators));
  return ctx;
});

/**
 * 画面へ渡すときの形。管理者は全部。管理者でない人には、本人に関係する分だけ渡す
 * （ほかの人が獲得者のお客様は "other" に置きかえる。調整担当の「達成後」の判定に、獲得者がいるかだけは要るため）。
 */
export function roleContextForViewer(ctx: RoleContext, viewerId: string, isAdmin: boolean): RoleContext {
  if (isAdmin) return ctx;
  const mine = (k: string) => k.startsWith(`${viewerId}|`);
  const pick = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([k]) => mine(k)));
  return {
    settings: ctx.settings,
    acquirerByCustomer: Object.fromEntries(Object.entries(ctx.acquirerByCustomer).map(([c, m]) => [c, m === viewerId ? m : "other"])),
    coordinators: ctx.coordinators.map((c) => ({ ...c, memberId: c.memberId === viewerId ? c.memberId : c.memberId ? "other" : null })),
    coordMinByMember: ctx.coordMinByMember[viewerId] != null ? { [viewerId]: ctx.coordMinByMember[viewerId] } : {},
    activeMonthsByCustomer: ctx.activeMonthsByCustomer,
    coordCounts: pick(ctx.coordCounts),
    ownCounts: pick(ctx.ownCounts),
  };
}

/** お客様1人の役割（顧客の画面で見せる・直す用） */
export async function getCustomerRoles(customerId: string): Promise<{
  ready: boolean;
  acquirerMemberId: string | null;
  coordinators: { id: string; memberId: string | null; startMonth: string }[];
}> {
  const sb = createAdminClient();
  const [c, h] = await Promise.all([
    sb.from("customers").select("acquirer_member_id").eq("id", customerId).maybeSingle(),
    sb.from("customer_coordinators").select("id, member_id, start_month").eq("customer_id", customerId).order("start_month"),
  ]);
  if (c.error || h.error) return { ready: false, acquirerMemberId: null, coordinators: [] };
  return {
    ready: true,
    acquirerMemberId: (c.data?.acquirer_member_id as string | null) ?? null,
    coordinators: (h.data ?? []).map((r) => ({ id: r.id, memberId: r.member_id ?? null, startMonth: String(r.start_month).slice(0, 7) })),
  };
}

/** 今月（日本時間） */
export function currentJstMonth(): string {
  return jstMonth(new Date().toISOString());
}
