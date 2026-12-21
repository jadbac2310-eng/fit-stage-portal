import { createAdminClient } from "./supabase";
import {
  type MemberContract, type ContractStatus, isContractStatus,
  APPENDIX_TYPES, NATIONALITIES, WORK_RESTRICTIONS,
} from "./member-contracts-types";

/**
 * 契約管理の読み書き（サーバーだけ）。表 member_contracts（RLS 有効・ポリシー無し＝ブラウザから直接は読めない）。
 * getMembers() には混ぜない（members はスタッフ全員の画面に送られるため）。
 * 読むのは「契約管理」の画面（代表だけ）と、本人の「状態・足りない情報」だけ。
 */

type Row = {
  member_id: string;
  appendix_type: string | null;
  status: string;
  missing_info: string | null;
  special_terms: string | null;
  nationality: string | null;
  residence_status: string | null;
  residence_expiry: string | null;
  work_restriction: string | null;
  outside_permission: boolean | null;
  outside_permission_expiry: string | null;
  card_checked_on: string | null;
  gmo_sent_on: string | null;
  signed_on: string | null;
  memo: string | null;
  updated_at: string | null;
};

const COLS = "member_id, appendix_type, status, missing_info, special_terms, nationality, residence_status, residence_expiry, work_restriction, outside_permission, outside_permission_expiry, card_checked_on, gmo_sent_on, signed_on, memo, updated_at";

const pick = <T extends { value: string }>(list: readonly T[], v: string | null): T["value"] | undefined =>
  list.some((x) => x.value === v) ? (v as T["value"]) : undefined;

function fromDb(r: Row): MemberContract {
  return {
    memberId: r.member_id,
    appendixType: pick(APPENDIX_TYPES, r.appendix_type),
    status: (isContractStatus(r.status) ? r.status : "preparing") as ContractStatus,
    missingInfo: r.missing_info ?? undefined,
    specialTerms: r.special_terms ?? undefined,
    nationality: pick(NATIONALITIES, r.nationality),
    residenceStatus: r.residence_status ?? undefined,
    residenceExpiry: r.residence_expiry ?? undefined,
    workRestriction: pick(WORK_RESTRICTIONS, r.work_restriction),
    outsidePermission: r.outside_permission ?? undefined,
    outsidePermissionExpiry: r.outside_permission_expiry ?? undefined,
    cardCheckedOn: r.card_checked_on ?? undefined,
    gmoSentOn: r.gmo_sent_on ?? undefined,
    signedOn: r.signed_on ?? undefined,
    memo: r.memo ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

/** 全員の分（代表の画面用）。表がまだ無いときは ready: false */
export async function getMemberContracts(): Promise<{ ready: boolean; map: Record<string, MemberContract> }> {
  const { data, error } = await createAdminClient().from("member_contracts").select(COLS);
  if (error) {
    console.error("[member-contracts] 読めませんでした", error.message);
    return { ready: false, map: {} };
  }
  const map: Record<string, MemberContract> = {};
  for (const r of (data ?? []) as Row[]) map[r.member_id] = fromDb(r);
  return { ready: true, map };
}

/** 1人の分 */
export async function getMemberContract(memberId: string): Promise<MemberContract | undefined> {
  const { data, error } = await createAdminClient().from("member_contracts").select(COLS).eq("member_id", memberId).maybeSingle();
  if (error || !data) return undefined;
  return fromDb(data as Row);
}

/** 本人に見せる分（状態と足りない情報だけ） */
export async function getOwnContractSummary(memberId: string): Promise<{ status: ContractStatus; missingInfo?: string } | undefined> {
  const { data, error } = await createAdminClient().from("member_contracts").select("status, missing_info").eq("member_id", memberId).maybeSingle();
  if (error || !data) return undefined;
  return { status: isContractStatus(data.status) ? data.status : "preparing", missingInfo: data.missing_info ?? undefined };
}

const nz = (v?: string | null) => (v && v.trim() ? v.trim() : null);

/** 1人の分を保存（無ければ作る） */
export async function saveMemberContract(c: MemberContract, updatedBy: string): Promise<{ error?: string; tableMissing?: boolean }> {
  const { error } = await createAdminClient().from("member_contracts").upsert({
    member_id: c.memberId,
    appendix_type: c.appendixType ?? null,
    status: c.status,
    missing_info: nz(c.missingInfo),
    special_terms: nz(c.specialTerms),
    nationality: c.nationality ?? null,
    residence_status: nz(c.residenceStatus),
    residence_expiry: c.residenceExpiry || null,
    work_restriction: c.workRestriction ?? null,
    outside_permission: c.outsidePermission ?? null,
    outside_permission_expiry: c.outsidePermissionExpiry || null,
    card_checked_on: c.cardCheckedOn || null,
    gmo_sent_on: c.gmoSentOn || null,
    signed_on: c.signedOn || null,
    memo: nz(c.memo),
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  }, { onConflict: "member_id" });
  if (!error) return {};
  const missing = error.code === "42P01" || /does not exist|schema cache/i.test(error.message ?? "");
  return { error: error.message, tableMissing: missing };
}
