import { createAdminClient } from "./supabase";
import { type ContractFile, type ContractFileKind, isContractFileKind } from "./member-contract-files-types";

/**
 * 契約書の PDF の保存と読み出し（サーバーだけ。2026-12-26）。
 * 保管場所 member-contracts は公開しない。開くときは、サーバーが1分だけ使える URL を作って渡す。
 * 表 member_contract_files は RLS 有効・ポリシー無し（ブラウザから直接は読めない）。
 */
export const CONTRACT_BUCKET = "member-contracts";
const URL_SECONDS = 60;

type Row = {
  id: string;
  member_id: string;
  kind: string;
  file_path: string;
  file_name: string;
  size_bytes: number | null;
  shared_with_member: boolean | null;
  uploaded_at: string;
};
const COLS = "id, member_id, kind, file_path, file_name, size_bytes, shared_with_member, uploaded_at";

function fromDb(r: Row): ContractFile {
  return {
    id: r.id,
    memberId: r.member_id,
    kind: (isContractFileKind(r.kind) ? r.kind : "draft") as ContractFileKind,
    fileName: r.file_name,
    sizeBytes: r.size_bytes ?? undefined,
    sharedWithMember: !!r.shared_with_member,
    uploadedAt: r.uploaded_at,
  };
}

/** 全員の分（代表の画面用）。表がまだ無いときは ready: false */
export async function getContractFilesMap(): Promise<{ ready: boolean; map: Record<string, ContractFile[]> }> {
  const { data, error } = await createAdminClient().from("member_contract_files").select(COLS).order("uploaded_at", { ascending: false });
  if (error) {
    console.error("[member-contract-files] 読めませんでした", error.message);
    return { ready: false, map: {} };
  }
  const map: Record<string, ContractFile[]> = {};
  for (const r of (data ?? []) as Row[]) (map[r.member_id] ??= []).push(fromDb(r));
  return { ready: true, map };
}

/** 本人に見せる分（「本人にも見せる」にしたものだけ） */
export async function getOwnSharedContractFiles(memberId: string): Promise<ContractFile[]> {
  const { data, error } = await createAdminClient().from("member_contract_files").select(COLS)
    .eq("member_id", memberId).eq("shared_with_member", true).order("uploaded_at", { ascending: false });
  if (error) return [];
  return ((data ?? []) as Row[]).map(fromDb);
}

async function getRow(id: string): Promise<Row | undefined> {
  const { data, error } = await createAdminClient().from("member_contract_files").select(COLS).eq("id", id).maybeSingle();
  if (error || !data) return undefined;
  return data as Row;
}
export async function getContractFile(id: string): Promise<ContractFile | undefined> {
  const r = await getRow(id);
  return r ? fromDb(r) : undefined;
}

/** 保存の場所の名前（日本語のファイル名は使わない。元の名前は file_name に残す） */
function newPath(memberId: string): string {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `${memberId}/${stamp}-${crypto.randomUUID().slice(0, 8)}.pdf`;
}

export async function saveContractFile(input: {
  memberId: string; kind: ContractFileKind; fileName: string; bytes: ArrayBuffer; uploadedBy: string;
}): Promise<{ error?: string; tableMissing?: boolean }> {
  const admin = createAdminClient();
  const path = newPath(input.memberId);
  const up = await admin.storage.from(CONTRACT_BUCKET).upload(path, input.bytes, { contentType: "application/pdf", upsert: false });
  if (up.error) return { error: up.error.message, tableMissing: /bucket not found/i.test(up.error.message) };
  const { error } = await admin.from("member_contract_files").insert({
    member_id: input.memberId,
    kind: input.kind,
    file_path: path,
    file_name: input.fileName.slice(0, 200),
    size_bytes: input.bytes.byteLength,
    uploaded_by: input.uploadedBy,
  });
  if (error) {
    await admin.storage.from(CONTRACT_BUCKET).remove([path]);
    const missing = error.code === "42P01" || /does not exist|schema cache/i.test(error.message ?? "");
    return { error: error.message, tableMissing: missing };
  }
  return {};
}

export async function setContractFileShared(id: string, shared: boolean): Promise<{ error?: string }> {
  const { error } = await createAdminClient().from("member_contract_files").update({ shared_with_member: shared }).eq("id", id);
  return error ? { error: error.message } : {};
}

export async function setContractFileKind(id: string, kind: ContractFileKind): Promise<{ error?: string }> {
  const { error } = await createAdminClient().from("member_contract_files").update({ kind }).eq("id", id);
  return error ? { error: error.message } : {};
}

export async function deleteContractFile(id: string): Promise<{ error?: string }> {
  const r = await getRow(id);
  if (!r) return {};
  const admin = createAdminClient();
  const rm = await admin.storage.from(CONTRACT_BUCKET).remove([r.file_path]);
  if (rm.error) return { error: rm.error.message };
  const { error } = await admin.from("member_contract_files").delete().eq("id", id);
  return error ? { error: error.message } : {};
}

/** 1分だけ開ける URL（ブラウザの中で PDF が開く。保存は PDF の画面の共有・ダウンロードから） */
export async function contractFileUrl(id: string): Promise<{ url?: string; file?: ContractFile }> {
  const r = await getRow(id);
  if (!r) return {};
  const { data, error } = await createAdminClient().storage.from(CONTRACT_BUCKET)
    .createSignedUrl(r.file_path, URL_SECONDS);
  if (error || !data?.signedUrl) return { file: fromDb(r) };
  return { url: data.signedUrl, file: fromDb(r) };
}
