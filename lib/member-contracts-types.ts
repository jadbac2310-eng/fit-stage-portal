/**
 * 契約管理（トレーナーごとの業務委託契約）の型・選択肢・判定。2026-12-21 尚樹。
 * 画面（ブラウザ）からも読むので、DB につながるものは置かない（読み書きは lib/member-contracts.ts）。
 * 全部を見て直せるのは代表（オーナー）だけ。サム・野口は一覧だけ（ContractListRow。2027-01-02）。本人には「状態」と「足りない情報」だけを見せる。
 */

export const APPENDIX_TYPES = [
  { value: "ja_trainer", label: "日本語トレーナー用" },
  { value: "en_trainer", label: "英語トレーナー用" },
  { value: "sam", label: "サム用" },
  { value: "noguchi", label: "野口愛美用" },
] as const;
export type AppendixType = (typeof APPENDIX_TYPES)[number]["value"];

export const CONTRACT_STATUSES = [
  { value: "preparing", label: "準備中", en: "Preparing", tone: "gray" },
  { value: "waiting_info", label: "情報待ち", en: "Waiting for info", tone: "amber" },
  { value: "sent", label: "送信済み", en: "Sent", tone: "blue" },
  { value: "signed", label: "締結済み", en: "Signed", tone: "green" },
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number]["value"];

export const NATIONALITIES = [
  { value: "japanese", label: "日本国籍" },
  { value: "foreign", label: "外国籍" },
] as const;
export type Nationality = (typeof NATIONALITIES)[number]["value"];

/** 在留カードの「就労制限の有無」と同じ書き方 */
export const WORK_RESTRICTIONS = [
  { value: "none", label: "就労制限なし" },
  { value: "status_only", label: "在留資格に基づく就労活動のみ可" },
  { value: "designated_only", label: "指定書により指定された就労活動のみ可" },
  { value: "not_allowed", label: "就労不可" },
] as const;
export type WorkRestriction = (typeof WORK_RESTRICTIONS)[number]["value"];

export interface MemberContract {
  memberId: string;
  appendixType?: AppendixType;
  status: ContractStatus;
  missingInfo?: string;
  specialTerms?: string;
  nationality?: Nationality;
  residenceStatus?: string;
  /** YYYY-MM-DD */
  residenceExpiry?: string;
  workRestriction?: WorkRestriction;
  outsidePermission?: boolean;
  outsidePermissionExpiry?: string;
  cardCheckedOn?: string;
  gmoSentOn?: string;
  signedOn?: string;
  memo?: string;
  updatedAt?: string;
}

export function labelOf<T extends { value: string; label: string }>(list: readonly T[], v?: string | null): string {
  return list.find((x) => x.value === v)?.label ?? "";
}

export function isContractStatus(v: unknown): v is ContractStatus {
  return CONTRACT_STATUSES.some((s) => s.value === v);
}

/** 日本時間の今日（YYYY-MM-DD） */
export function jstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD に月を足す（月末は詰める：1/31 + 1か月 = 2/28） */
export function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** 2つの日付の差（日数。b − a） */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** 期限が近いと見なす長さ（2か月） */
export const EXPIRY_WARN_MONTHS = 2;

export interface ContractAlert {
  kind: "residence" | "permission" | "not_allowed";
  /** 画面に出す文 */
  text: string;
  en: string;
  /** 期限を過ぎている */
  past?: boolean;
}

/**
 * 一覧で目立たせる理由。外国籍（または在留資格の情報が入っている人）だけを見る。
 * ・在留期間の満了日が2か月以内か、もう過ぎている
 * ・資格外活動許可の期限が2か月以内か、もう過ぎている
 * ・就労不可なのに資格外活動許可が無い
 */
export function contractAlerts(c: Partial<MemberContract> | undefined, today: string = jstToday()): ContractAlert[] {
  if (!c || c.nationality === "japanese") return [];
  const out: ContractAlert[] = [];
  const limit = addMonthsYmd(today, EXPIRY_WARN_MONTHS);
  const near = (date: string, what: string, en: string, kind: ContractAlert["kind"]) => {
    if (date > limit) return;
    const d = daysBetween(today, date);
    out.push(d < 0
      ? { kind, text: `${what}が過ぎています（${date.replaceAll("-", "/")}）`, en: `${en} has passed (${date})`, past: true }
      : { kind, text: `${what}まであと${d}日（${date.replaceAll("-", "/")}）`, en: `${en} in ${d} day(s) (${date})` });
  };
  if (c.residenceExpiry) near(c.residenceExpiry, "在留期間の満了日", "Period of stay expiry", "residence");
  if (c.outsidePermission && c.outsidePermissionExpiry) near(c.outsidePermissionExpiry, "資格外活動許可の期限", "Work permission expiry", "permission");
  if (c.workRestriction === "not_allowed" && !c.outsidePermission) {
    out.push({ kind: "not_allowed", text: "就労不可で、資格外活動許可がありません", en: "Not allowed to work, and no work permission" });
  }
  return out;
}

/**
 * 保存のときの状態。GMOサインの送信日を新しく入れたら「送信済み」、締結日を新しく入れたら「締結済み」に進める。
 * 日付を入れずに状態だけ変えたときは、選んだ状態のまま（あとから手でも変えられる）。
 */
export function nextContractStatus(
  prev: Pick<MemberContract, "gmoSentOn" | "signedOn"> | undefined,
  next: Pick<MemberContract, "status" | "gmoSentOn" | "signedOn">,
): ContractStatus {
  if (next.signedOn && !prev?.signedOn) return "signed";
  if (next.gmoSentOn && !prev?.gmoSentOn && next.status !== "signed") return "sent";
  return next.status;
}

/** 一覧の並び：目立たせる人 → 情報待ち → 準備中 → 送信済み → 締結済み、同じなら名前順 */
export function contractSortKey(c: Partial<MemberContract> | undefined, today?: string): number {
  if (contractAlerts(c, today).length > 0) return 0;
  const order: Record<ContractStatus, number> = { waiting_info: 1, preparing: 2, sent: 3, signed: 4 };
  return order[c?.status ?? "preparing"];
}

/**
 * サム・野口に見せる一覧の1行（2027-01-02 尚樹「契約管理はサム、あいみはみれるよ」→「一覧だけ」）。
 * 個別条件・メモ・国籍・在留資格の種類・住所・口座・研修の額・契約書の PDF は入れない（ブラウザに送らない）。
 */
export interface ContractListRow {
  id: string;
  name: string;
  status: ContractStatus;
  missingInfo?: string;
  signedOn?: string;
  sentOn?: string;
  residenceExpiry?: string;
  alerts: ContractAlert[];
}

export function contractListRows(
  members: readonly { id: string; name: string }[],
  map: Readonly<Record<string, MemberContract | undefined>>,
  today: string = jstToday(),
): ContractListRow[] {
  return [...members]
    .sort((a, b) => contractSortKey(map[a.id], today) - contractSortKey(map[b.id], today) || a.name.localeCompare(b.name, "ja"))
    .map((m) => {
      const c = map[m.id];
      return {
        id: m.id, name: m.name, status: c?.status ?? "preparing", missingInfo: c?.missingInfo,
        signedOn: c?.signedOn, sentOn: c?.gmoSentOn, residenceExpiry: c?.residenceExpiry, alerts: contractAlerts(c, today),
      };
    });
}
