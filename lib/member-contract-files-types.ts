/**
 * 契約書の PDF（2026-12-26）。画面とサーバーの両方から読む、決まりだけのファイル。
 * 保存・読み出しは lib/member-contract-files.ts（サーバーだけ）。
 */

export const CONTRACT_FILE_KINDS = [
  { value: "draft", label: "署名前", en: "Before signing" },
  { value: "signed", label: "署名ずみ", en: "Signed" },
] as const;
export type ContractFileKind = (typeof CONTRACT_FILE_KINDS)[number]["value"];
export const isContractFileKind = (v: unknown): v is ContractFileKind =>
  CONTRACT_FILE_KINDS.some((k) => k.value === v);

export interface ContractFile {
  id: string;
  memberId: string;
  kind: ContractFileKind;
  fileName: string;
  sizeBytes?: number;
  uploadedAt: string;
}

/**
 * 本人が自分の契約書を開けるか（2027-01-01 尚樹「サインしてる人だけ。それ以外はまだ見れないように。サインしたら自動的に」）。
 * 契約の状態が「締結済み」なら、自分の分は全部開ける。前の「本人にも見せる」のチェックは無くした。
 */
export const memberCanSeeContractFiles = (status?: string | null): boolean => status === "signed";

/** 1つの PDF の上限（20MB。保管場所の上限と同じ） */
export const CONTRACT_FILE_MAX_BYTES = 20 * 1024 * 1024;

function tokens(s: string): string[] {
  return s
    .normalize("NFKC")
    .replace(/\.pdf$/i, "")
    .replace(/^業務委託契約書[_\s]*/, "")
    .replace(/^契約のポイント[_\s]*/, "")
    .replace(/様$/, "")
    .replace(/[（(][^）)]*[）)]/g, "")
    .toLowerCase()
    .split(/[\s_・･　\-]+/)
    .filter(Boolean);
}

/**
 * PDF のファイル名から、その人を探す（まとめて入れるとき用）。
 * 「業務委託契約書_高橋奈七永様.pdf」→ 高橋 奈七永、「業務委託契約書_Samuel_Ancora.pdf」→ Ancora Samuel（名と姓の順は問わない）。
 * 見つからない・2人以上に当たるときは undefined（画面で人を選んでもらう）。
 */
export function matchContractFile<T extends { id: string; name: string }>(fileName: string, members: T[]): T | undefined {
  const ft = tokens(fileName);
  if (ft.length === 0) return undefined;
  const joined = ft.join("");
  const key = [...ft].sort().join("|");
  const hits = members.filter((m) => {
    const mt = tokens(m.name);
    if (mt.length === 0) return false;
    return mt.join("") === joined || [...mt].sort().join("|") === key;
  });
  return hits.length === 1 ? hits[0] : undefined;
}

export function formatSize(bytes?: number): string {
  if (bytes == null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
