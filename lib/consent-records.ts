import { createAdminClient, fetchAllRows } from "./supabase";
export type { ConsentRecord, NewConsentRecord } from "./consent-records-types";
import type { ConsentRecord, NewConsentRecord } from "./consent-records-types";

/**
 * 確認事項への同意の記録（2026-11-30 尚樹「同意の記録をポータルに一覧で持つ」）。
 *
 * HPのフォーム（体験予約・英語の初回フォーム・入会フォーム4枚）で、お客様が
 * 「健康状態・ケガ・個人情報の取り扱いに関する確認事項」に同意して送ったとき、
 * 受け口（reserve-webhook・join-webhook）が1件ずつここに残す。
 */

type DbRow = {
  id: string;
  agreed_at: string;
  customer_id: string | null;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  date_of_birth: string | null;
  form: string;
  language: string | null;
  consent_version: string | null;
  health_answer: string | null;
  health_detail: string | null;
  application_id: string | null;
  counseling?: string | null;
};

function fromDb(row: DbRow): ConsentRecord {
  return {
    id:             row.id,
    agreedAt:       row.agreed_at,
    customerId:     row.customer_id ?? undefined,
    fullName:       row.full_name,
    email:          row.email ?? undefined,
    phoneNumber:    row.phone_number ?? undefined,
    dateOfBirth:    row.date_of_birth ?? undefined,
    form:           row.form,
    language:       row.language ?? undefined,
    consentVersion: row.consent_version ?? undefined,
    healthAnswer:   row.health_answer ?? undefined,
    healthDetail:   row.health_detail ?? undefined,
    applicationId:  row.application_id ?? undefined,
    counseling:     row.counseling ?? undefined,
  };
}

const clip = (v: string | undefined, max: number) => {
  const s = (v ?? "").trim();
  return s === "" ? null : s.slice(0, max);
};

/** 1件残す。できた記録の id を返す（自動で体験につなぐときに使う。2026-12-24） */
export async function addConsentRecord(input: NewConsentRecord): Promise<string> {
  const client = createAdminClient();
  const { data, error } = await client.from("consent_records").insert({
    ...(input.agreedAt ? { agreed_at: input.agreedAt } : {}),
    customer_id:     input.customerId ?? null,
    full_name:       input.fullName.trim().slice(0, 200),
    email:           clip(input.email, 200),
    phone_number:    clip(input.phoneNumber, 60),
    // 書くのは値があるときだけ（列を足す前の環境でも、ほかのフォームの記録は今までどおり残せるように）
    ...(input.dateOfBirth ? { date_of_birth: input.dateOfBirth } : {}),
    form:            input.form.trim().slice(0, 60),
    language:        clip(input.language, 10),
    consent_version: clip(input.consentVersion, 40),
    health_answer:   clip(input.healthAnswer, 20),
    health_detail:   clip(input.healthDetail, 2000),
    application_id:  input.applicationId ?? null,
    // カウンセリングシートのときだけ書く（列を足す前の環境でも、ほかの記録は今までどおり残せるように）
    ...(input.counseling ? { counseling: input.counseling.trim().slice(0, 4000) } : {}),
  }).select("id").single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

/** 1件だけ読む（無ければ null） */
export async function getConsentRecord(id: string): Promise<ConsentRecord | null> {
  const client = createAdminClient();
  const { data, error } = await client.from("consent_records").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? fromDb(data as DbRow) : null;
}

/**
 * 同意の記録を顧客とつなぐ（同意ボタンで届いた記録から、あとで顧客・体験を作ったとき）。
 * まだ顧客とつながっていない記録だけを書きかえる（二度押しで別の顧客に付け替わらないように）。
 */
export async function linkConsentRecordToCustomer(id: string, customerId: string): Promise<void> {
  const client = createAdminClient();
  const { error } = await client
    .from("consent_records")
    .update({ customer_id: customerId })
    .eq("id", id)
    .is("customer_id", null);
  if (error) throw new Error(error.message);
}

/**
 * 記録を1件消す（2026-12-01 尚樹「消すボタンたす」。試しで送った記録が一覧に残るため）。
 * 消えるのは同意の記録だけ。顧客・体験レッスン・入会申込書はそのまま。
 */
export async function deleteConsentRecord(id: string): Promise<void> {
  const client = createAdminClient();
  const { error } = await client.from("consent_records").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * 一覧（新しい順）。表がまだ無い（SQL を流す前）ときは ready: false を返して、
 * 画面のほうで「まだ準備ができていません」と出せるようにする。
 */
export async function getConsentRecords(): Promise<{ ready: boolean; records: ConsentRecord[] }> {
  try {
    const client = createAdminClient();
    const { data, error } = await fetchAllRows((from, to) => client
      .from("consent_records")
      .select("*")
      .order("agreed_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to));
    if (error) return { ready: false, records: [] };
    return { ready: true, records: (data as DbRow[]).map(fromDb) };
  } catch {
    return { ready: false, records: [] };
  }
}

/**
 * HPから届いた中身（受け口の body）から、同意の記録に要る所を取り出す。
 * `consent_agreed` が空（古い画面から届いた・同意の欄が無いフォーム）なら null。
 */
export type ConsentFields = {
  consent_agreed?: string;
  consent_version?: string;
  consent_form?: string;
  consent_lang?: string;
  health_answer?: string;
  health_detail?: string;
};

export function hasConsent(body: ConsentFields): boolean {
  return (body.consent_agreed ?? "").trim() !== "";
}
