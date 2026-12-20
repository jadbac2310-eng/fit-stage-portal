import { createAdminClient } from "./supabase";

/**
 * トレーナー・スタッフの個人の連絡先（住所・電話番号）。2026-12-20 尚樹の依頼。
 *
 * members（担当者の一覧）とは別の表 member_private に置く。members はスケジュールなどの画面にも
 * スタッフ全員の分が送られるので、そこに住所を入れると全員のブラウザに届いてしまうため。
 * 読むのは担当者マスタの画面だけ：管理者は全員の分、スタッフは自分の分だけ（page.tsx で絞る）。
 * 表は RLS が有効でポリシーが無いので、ブラウザから直接は読めない（サーバーの管理者用のつながりだけ）。
 * メールアドレスとインボイス登録番号は前から members にある（ログインとコミッション明細に使う）。
 */
export interface MemberPrivate {
  postalCode?: string;
  address?: string;
  phone?: string;
}

type Row = { member_id: string; postal_code: string | null; address: string | null; phone: string | null };

export async function getMemberPrivateMap(memberIds: string[]): Promise<Record<string, MemberPrivate>> {
  if (memberIds.length === 0) return {};
  const { data, error } = await createAdminClient()
    .from("member_private")
    .select("member_id, postal_code, address, phone")
    .in("member_id", memberIds);
  // 表がまだ無い環境などでは、空のまま出す（画面は欄が空になるだけ）
  if (error) {
    console.error("[member-private] 読めませんでした", error.message);
    return {};
  }
  const map: Record<string, MemberPrivate> = {};
  for (const r of (data ?? []) as Row[]) {
    map[r.member_id] = {
      postalCode: r.postal_code ?? undefined,
      address: r.address ?? undefined,
      phone: r.phone ?? undefined,
    };
  }
  return map;
}

/** 郵便番号は数字7けたを「123-4567」に。全角の数字・ハイフンも直す。7けたでなければ書いたまま */
export function normalizePostalCode(raw: string): string {
  const half = raw.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[ー－‐−〒\s]/g, "-");
  const digits = half.replace(/[^0-9]/g, "");
  return digits.length === 7 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : half.replace(/^-+|-+$/g, "");
}

/** 電話番号は全角の数字を半角に。形は書いたまま（携帯・固定・海外の番号があるため） */
export function normalizePhone(raw: string): string {
  return raw.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[ー－‐−]/g, "-");
}

/** フォームの「privateField」の印があるときだけ読む（欄が無いフォームからは触らない） */
export function readMemberPrivate(formData: FormData): MemberPrivate | undefined {
  if (formData.get("privateField") === null) return undefined;
  const get = (k: string) => ((formData.get(k) as string | null) ?? "").trim();
  return {
    postalCode: normalizePostalCode(get("postalCode")).slice(0, 10) || undefined,
    address: get("address").slice(0, 300) || undefined,
    phone: normalizePhone(get("phone")).slice(0, 30) || undefined,
  };
}

export async function saveMemberPrivate(memberId: string, p: MemberPrivate): Promise<void> {
  const { error } = await createAdminClient()
    .from("member_private")
    .upsert({
      member_id: memberId,
      postal_code: p.postalCode ?? null,
      address: p.address ?? null,
      phone: p.phone ?? null,
      updated_at: new Date().toISOString(),
    });
  if (error) throw new Error(`住所・電話番号を保存できませんでした：${error.message}`);
}
